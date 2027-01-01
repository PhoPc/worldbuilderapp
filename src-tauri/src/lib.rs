use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::ipc::{InvokeBody, Request, Response};

struct StartupProjectPath(Mutex<Option<String>>);

fn clean_windows_verbatim_path(path: &Path) -> String {
    let raw = path.to_string_lossy();
    if let Some(unc) = raw.strip_prefix(r"\\?\UNC\") {
        return format!(r"\\{unc}");
    }
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

fn is_project_extension(path: &Path) -> bool {
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase())
        .unwrap_or_default();
    ext == "wb2d" || ext == "wb3d"
}

fn extract_startup_project_path() -> Option<String> {
    for arg in std::env::args().skip(1) {
        let trimmed = arg.trim();
        if trimmed.is_empty() || trimmed.starts_with('-') {
            continue;
        }
        let candidate = PathBuf::from(trimmed);
        let resolved = fs::canonicalize(&candidate).unwrap_or_else(|_| {
            if candidate.is_absolute() {
                candidate
            } else {
                std::env::current_dir()
                    .map(|cwd| cwd.join(&candidate))
                    .unwrap_or(candidate)
            }
        });
        if resolved.is_file() && is_project_extension(&resolved) {
            return Some(clean_windows_verbatim_path(&resolved));
        }
    }
    None
}

const MAX_FILE_BYTES: u64 = 250 * 1024 * 1024;
const ALLOWED_EXTENSIONS: &[&str] = &[
    "wb2d", "wb3d", "png", "jpg", "jpeg", "webp", "svg", "glb", "gltf", "obj", "json", "ttf",
    "otf", "woff2", "zip", "gd", "cs", "txt",
];

fn hex_val(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn percent_decode_utf8(input: &str) -> Result<String, String> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return Err("Invalid percent-encoding in file path.".to_string());
            }
            let hi = hex_val(bytes[i + 1])
                .ok_or_else(|| "Invalid percent-encoding hex digit.".to_string())?;
            let lo = hex_val(bytes[i + 2])
                .ok_or_else(|| "Invalid percent-encoding hex digit.".to_string())?;
            out.push((hi << 4) | lo);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "File path is not valid UTF-8.".to_string())
}

fn validate_path(raw_path: &str) -> Result<PathBuf, String> {
    if raw_path.trim().is_empty() {
        return Err("File path is empty.".to_string());
    }
    if raw_path.contains('\0') {
        return Err("File path contains an invalid null byte.".to_string());
    }
    let path = Path::new(raw_path);
    if !path.is_absolute() {
        return Err("File path must be absolute.".to_string());
    }
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase())
        .unwrap_or_default();
    if !ALLOWED_EXTENSIONS.contains(&ext.as_str()) {
        return Err(format!("Disallowed file extension: .{ext}"));
    }
    Ok(path.to_path_buf())
}

#[tauri::command]
fn read_validated_file(path: String) -> Result<Response, String> {
    let target = validate_path(&path)?;
    let meta = fs::metadata(&target).map_err(|e| format!("Failed to read file metadata: {e}"))?;
    if !meta.is_file() {
        return Err("Target path is not a regular file.".to_string());
    }
    if meta.len() > MAX_FILE_BYTES {
        return Err("File exceeds the 250 MB size limit.".to_string());
    }
    let bytes = fs::read(&target).map_err(|e| format!("Failed to read file: {e}"))?;
    Ok(Response::new(bytes))
}

#[tauri::command]
fn write_validated_file(request: Request<'_>) -> Result<u64, String> {
    let header_value = request
        .headers()
        .get("x-file-path")
        .ok_or_else(|| "Missing x-file-path header.".to_string())?
        .to_str()
        .map_err(|_| "x-file-path header must be valid ASCII.".to_string())?;
    let decoded_path = percent_decode_utf8(header_value)?;
    let target = validate_path(&decoded_path)?;

    let bytes = match request.body() {
        InvokeBody::Raw(raw) => raw,
        InvokeBody::Json(_) => return Err("Expected raw binary payload.".to_string()),
    };
    let len = bytes.len() as u64;
    if len > MAX_FILE_BYTES {
        return Err("File exceeds the 250 MB size limit.".to_string());
    }

    let mut file = File::create(&target).map_err(|e| format!("Failed to create file: {e}"))?;
    file.write_all(bytes)
        .map_err(|e| format!("Failed to write file: {e}"))?;
    file.flush()
        .map_err(|e| format!("Failed to flush file: {e}"))?;
    Ok(len)
}

#[tauri::command]
fn take_startup_project_path(state: tauri::State<'_, StartupProjectPath>) -> Option<String> {
    state.0.lock().ok().and_then(|mut slot| slot.take())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let startup_path = extract_startup_project_path();
    tauri::Builder::default()
        .manage(StartupProjectPath(Mutex::new(startup_path)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            read_validated_file,
            write_validated_file,
            take_startup_project_path
        ])
        .run(tauri::generate_context!())
        .expect("error while running WorldBuilder Studio");
}
