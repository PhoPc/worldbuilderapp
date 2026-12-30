# Technical Specification (SPEC.md)

## 1. Genel Bakış
Bu uygulama, worldbuilding ve oyun geliştirme süreçleri için iki bağımsız çalışma alanını tek çatı altında birleştiren bir editördür:
1. **2D Dünya Haritası Editörü:** Büyük ölçekli dünya ve bölge haritaları çizmek, dokulu boyama yapmak, stamp/yazı yerleştirmek ve esnek oranlarda dışa aktarmak için.
2. **3D Bölüm Editörü & Mini Harita Üreticisi:** Taktik/espiyonaj oyunları için hızlı 3D bölüm bloklamak (greybox/level design), harici 3D modellerle sahne kurmak, 3D sahneyi dışa aktarmak ve aynı bölümden doğrudan oyuna hazır 2D mini harita üretmek için.

Referans arayüz taslakları `docs/mockups/` klasöründedir:
- `01-hub-and-new-2d-map.jpg`
- `02-main-menu-and-2d-export.jpg`
- `03-2d-map-editor.jpg`
- `04-3d-level-editor.jpg`

---

## 2. Başlangıç Ekranı (Hub) ve Genel Ayarlar
*Referans: `01-hub-and-new-2d-map.jpg` ve `02-main-menu-and-2d-export.jpg`*

### 2.1 Hub Yerleşimi (İki Sütunlu)
- **Sol Sütun:**
  - **New Project:**
    - `2D Map` butonu (tıklandığında **New 2D Map Resolution Modal** açılır).
    - `3D Level` butonu (yeni boş 3D sahne ile 3D Bölüm Editörünü açar; proje adı sorulabilir).
  - **Open Project:** Kayıtlı 2D veya 3D proje dosyasını açar.
  - **Preferences (Hızlı Ayarlar):**
    - `Theme`: Açılır liste (`Light` / `Dark`).
    - `Language`: Açılır liste (`English` / `Türkçe`).
    - `Default project folders`: 2D projeleri için klasör yolu + klasör seçici ikonu, 3D projeleri için klasör yolu + klasör seçici ikonu.
- **Sağ Sütun (`Recent Projects`):**
  - Son açılan projelerin listesi.
  - Her satırda: Proje türü rozeti (`2D` veya `3D`), proje adı, sağ tarafta projeyi açma/klasörde gösterme veya listeden kaldırma ikonu.

### 2.2 New 2D Map Resolution Modal
`2D Map` butonuna tıklandığında açılır:
- **Preset Resolutions (Hazır Çözünürlükler):**
  - `Width x Height (Ratio)` biçiminde listelenen ön tanımlı şablonlar (ör. `1920 x 1080 (16:9)`, `2048 x 2048 (1:1)`, `4096 x 2048 (2:1)`).
  - **Add Custom Preset Resolution** butonu: Kullanıcının kendi sık kullandığı ölçüleri kalıcı olarak şablon listesine eklemesini sağlar.
- **Custom Resolution:**
  - `Width (px)` x `Height (px)` sayısal giriş alanları, opsiyonel proje adı girişi ve **Create** butonu.

### 2.3 Ortak `Main` Açılır Menüsü ve Settings Penceresi
Her iki editörün sol üstündeki `Main` butonuna tıklandığında açılır:
- `New 2D Project`
- `New 3D Project`
- `Save As...`
- `Open 2D Project`
- `Open 3D Project`
- `Preferences` → **Settings Window** modalını açar (Theme, Language, Default 2D/3D Folders, Auto-save aralığı, Undo limit ayarı, klavye kısayolları özeti).
- `Back to Hub` (Başlangıç ekranına dön).

---

## 3. 2D Dünya Haritası Editörü
*Referans: `03-2d-map-editor.jpg`*

### 3.1 Üst Çubuk (Top Bar)
Soldan sağa sırasıyla:
1. Uygulama logosu (`logo.png`)
2. `Main` (açılır menü)
3. `Save`
4. `Undo` (`<-`) ve `Redo` (`->`) — standart sol-geri, sağ-ileri sırası
5. `Zoom In` (artı büyüteç) ve `Zoom Out` (eksi büyüteç) + mevcut zoom yüzdesi
6. `Export` (2D Export Options modalını açar)
7. `Map Information` bilgi şeridi: Proje adı, dosya/tuval boyutu ve `Width x Height px` ölçüsü
8. Masaüstü pencere kontrolleri (web modunda gizli, Electron/Tauri modunda aktif)

### 3.2 Sol Araç Çubuğu (Left Tool Panel)
Yukarıdan aşağıya kategorize edilmiş araç blokları:
1. **Selection Tools:**
   - `Lasso` (serbest çizimle alan veya içindeki stamp'ları seçme)
   - `Square` (dikdörtgen kutu seçimi / marquee)
   - `Single Stamp` (tekli stamp veya metin nesnesi seçimi)
   - `Multi Select` (Shift/çoklu tıklama veya kutu ile birden fazla nesneyi gruplayıp toplu taşıma, döndürme ve büyütüp küçültme)
2. **Brush:**
   - Fırça ucu/stili seçicileri (Yuvarlak, Kare, Yumuşak/Sprey, Dokulu Fırça ve diğer temel uçlar)
   - **`Add Brush` (Custom Brush / Özel Fırça Ucu):** Kullanıcının kendi `.png` / `.webp` fırça ucu maskesini yüklemesini sağlar; `Brush Texture` (dikişsiz yüzey deseni) özelliğinden farklı olarak görselin alfa kanalını (tamamen opaksa beyaz-üzeri-koyu parlaklık maskesini) fırça ucu şekli olarak kullanır ve seçili Color Ring rengi, `Brush Size` ve `Opacity %` değerleriyle boyama yapar.
   - `Opacity %` sayısal giriş/kaydırıcı (`0–100`, varsayılan `100`)
   - `Brush Size` (`px` cinsinden giriş/kaydırıcı)
3. **Fill Tools (Alan Doldurma Araçları):**
   - `Lasso Fill`: Serbest poligon çizerek aktif boya katmanında seçili renk veya fırça dokusu + `Opacity %` ile alan doldurur.
   - `Bucket Fill` (Boya Kovası): Aktif boya katmanında `Tolerance (0–100)`, `Opacity %` ve düz renk / fırça dokusu ile hızlı alan doldurur (aktif Square/Lasso seçimi içine tıklandığında yalnızca seçili alanı doldurur).
4. **Stamp Tool:**
   - Sağdaki `Stamp Lib` panelinden seçilen PNG görselini tuvale tıkla-yapıştır veya sürükle-bırak ile bağımsız nesne olarak ekler; yerleştirme öncesi boyut ve rastgele/sabit açı ayarı destekler.
5. **Eraser:**
   - Silgi uç stilleri (Yumuşak / Sert / Kare)
   - `Opacity %` (`0–100`)
   - `Eraser Size` (`px`)
6. **Pan Tool:**
   - El ikonu; tuvali sürükleyerek kaydırma (Space basılı tutarak geçici aktifleşme desteklenir).
7. **Write Tool (`T`):**
   - Harita üzerine şehir, bölge veya deniz isimleri yazmak için düzenlenebilir metin nesnesi ekler.
   - `Font` açılır listesi + **`Add Font`** butonu (`.ttf`, `.otf`, `.woff2` yükleme).
   - `Opacity` ve `Size` ayarları (seçili rengi sağdaki Color Ring'den alır).

### 3.3 Orta Alan (Canvas Viewport)
- Kullanıcının belirlediği piksel ölçülerinde tuval alanı.
- Mouse tekerleği ile odak noktasından zoom, Space+sürükle ile pan.
- Seçili tekli veya çoklu stamp/metin grubu etrafında tutamaçlı dönüştürme kutusu (transform bounding box — köşeden orantılı veya kenardan serbest ölçekleme ve döndürme).

### 3.4 Sağ Panel (Right Inspector & Libraries)
Yukarıdan aşağıya 4 bölüm:
1. **Color Ring:** Etkileşimli HSV/HSL renk çemberi + hex renk kodu girişi.
2. **Brush Texture:**
   - Başlık yanında **`Add Texture`** butonu (kullanıcının kendi PNG dokusunu yüklemesi için).
   - Önizleme ızgarası (varsayılan örnekler: `grass.png`, `rock.png` vb.) — seçildiğinde fırça boyaması bu dokuyu desen olarak uygular.
3. **Stamp Lib:**
   - Başlık yanında **`Add Stamps`** butonu (tekli veya toplu şeffaf PNG yükleme).
   - Önizleme ızgarası (ör. `house.png`, `forge.png`, `factory.png`, ağaçlar vb.).
4. **Layers:**
   - Katman listesi (`Layer 1`, `Layer 2`...).
   - Her katmanda: Görünürlük kutucuğu (göz/checkbox), katman adı, katman türü göstergesi (Boya / Nesne), katman şeffaflığı (`opacity`) ve sıralama/silme/kilitleme seçenekleri.
   - Alt kısımda yeni katman ekleme (`+`) butonu.

---

## 4. 2D Export Options Modal
*Referans: `02-main-menu-and-2d-export.jpg`*

4 sütunlu geniş modal düzeni:
- **Sütun 1 (Preview & Content):**
  - `Live Preview`: Ayar değişikliklerini (sıkıştırma, genişletme, kırpma, katman kapatma) anlık gösteren önizleme kutusu.
  - Altında boyut karşılaştırması: `Original: 2048x1024` / `Export: 1024x1024`.
  - `Export Content`: `All Layers` veya `Layer Selection` (hangi katmanların dahil edileceğini seçme).
- **Sütun 2 (Dimensions & Scope):**
  - `Size and Ratio`: `Width (px)`, `Height (px)`, `Lock Ratio` aç/kapa anahtarı.
  - `Percentage Scaling`: `Width %`, `Height %` girişleri (piksel alanlarıyla çift yönlü senkronize).
  - `Export Scope`: `All Canvas`, `Just Filled Area` (boş kenarları otomatik kırp), `Selected Area` (aktif Square/Lasso seçim alanı).
- **Sütun 3 (Fit, Resampling & Format):**
  - `Fit Mode` *(Lock Ratio kapalıyken aktif)*: `Stretch` (sıkıştır/genişlet), `Crop` (kırparak doldur), `Fit` (oranı koruyup boşluk bırak).
  - `Resampling Options`: `Soft (Bilinear/Bicubic)` veya `Sharp (Nearest Neighbor)`.
  - `Transparent Background` kutucuğu (PNG/WebP için).
  - `Image Format`: Açılır liste (`PNG`, `JPG`, `WebP`).
  - `Image Quality`: Kaydırıcı + yüzde girişi + `Lossless` seçeneği.
- **Sütun 4 (Output Info & Actions):**
  - `Export Name` dosya adı girişi.
  - `Estimated Size`: Tahmini çıktı boyutu (`... MB` / `KB`).
  - Alt sağ köşede `Cancel` ve `Export` butonları.

---

## 5. 3D Bölüm Editörü
*Referans: `04-3d-level-editor.jpg`*

### 5.1 Üst Çubuk (Top Bar)
Soldan sağa sırasıyla:
1. Uygulama logosu
2. `Main` (açılır menü)
3. `Save`
4. `Open`
5. `Undo` (`<-`) ve `Redo` (`->`)
6. `Snap` aç/kapa anahtarı
7. `Step Scale` sayısal girişi (ör. `0.5 m` — grid snap adım büyüklüğü)
8. `Export Minimap` (Mini Harita modalını açar)
9. `Export 3D Scene` (sahneyi `.glb` ve isteğe bağlı `.json` yerleşim dosyası olarak dışa aktarır)

### 5.2 Sol Araç Çubuğu (Left Tool Panel)
1. **Transform Tools** (2x2 temiz ve hizalı ikon+etiket ızgarası):
   - `Select` (`Q`)
   - `Move` (`W`)
   - `Rotate` (`E`)
   - `Scale` (`R`)
2. **3D Objects (Hazır Primitifler):**
   - `Cylinder / Sphere` (daire/silindir)
   - `Cube / Box` (kare/dikdörtgen prizma — duvar ve siperler için)
   - `Triangular Prism / Pyramid` (üçgen prizma/rampa)
   - `Floor Plane` (zemin düzlemi)
3. **Yardımcı Bölüm Araçları:**
   - `Duplicate` (`Ctrl+D`), `Delete` (`Del`), `Focus Selected` (`F`), `Camera Mode` (`Perspective` / `Top Orthographic`), `Toggle Grid`.

### 5.3 Orta Alan (3D Viewport)
- Metre ölçekli (1 birim = 1m) ızgaralı 3D çalışma sahnesi.
- Sağ üst köşede etkileşimli **`Cam Rotation`** yön küpü/eksen gizmosu (X/Y/Z veya Top/Front/Side tıklanabilir kamera hizalama).
- Seçili objede aktif araca göre 3D Transform Gizmo (Move/Rotate/Scale).

### 5.4 Sağ Panel (Inspector, Textures, Custom Objects)
Yukarıdan aşağıya 3 bölüm:
1. **Inspector:**
   - `Object Location`: `X`, `Y`, `Z` (metre).
   - `Scale` (Dimensions): `X`, `Y`, `Z` (metre).
   - `Rotation (degree)`: `X°`, `Y°`, `Z°`.
   - `Selected Object Texture`: Seçili objeye atanmış dokunun önizlemesi, renk tonu (tint) ve doku kaldırma/tekrarlama (UV tile) ayarı.
   - `Minimap Tag`: Mini harita çıktısı için semantik etiket (`Wall`, `Cover`, `Floor`, `Door`, `Ceiling`, `Custom`).
2. **Textures:**
   - Hazır dahili dokular (`Grass`, `Sand`, `Brick`) + yeni doku ekleme (`+`) butonu.
   - Bir dokuya tıklandığında seçili objeye uygulanır veya objenin üzerine sürüklenip bırakılabilir.
3. **Custom Objects:**
   - İçe aktarılan `.glb` / `.obj` modellerinin küçük önizleme (thumbnail) rafı.
   - Altında **`Add Object`** butonu (dosya seçici ile yeni 3D model ekler).
   - Raftaki herhangi bir modele tıklandığında veya sahneye sürüklendiğinde sahneye yeni bir örnek (instance) olarak eklenir.

---

## 6. 3D Export Minimap Modal
*`2D Export Options` modalıyla tutarlı iki/çok sütunlu görsel dilde tasarlanır.*

- **Sol/Orta Ayar Sütunları:**
  - **Camera & Slice:**
    - Kadraj Modu: `Auto-Fit Scene` / `Custom Bounds` + `Padding (m)`.
    - Yükseklik Kesiti: `Min Y (m)` ve `Max Y (m)` (üst kat ve tavanları kesmek için).
    - Döndürme: `0°`, `90°`, `180°`, `270°` veya serbest açı.
  - **Render Style:**
    - `Tactical / Blueprint` (düz renk dolgu + net dış kontur)
    - `Top-Down Shaded` (sahnedeki gerçek dokular ve temel ışıkla üstten görünüm)
    - `Black & White Mask` (yürünebilir/engel maskesi)
  - **Tag Visibility & Colors:**
    - `Wall`, `Cover`, `Floor`, `Door`, `Ceiling`, `Custom` etiketleri için ayrı ayrı **Göster/Gizle** (`Ceiling` varsayılan kapalı) ve Taktik modda **Dolgu Rengi / Kontur Kalınlığı**.
  - **Overlay & Output:**
    - Grid çizgileri aç/kapa, aralık (`1m` / `5m`), şeffaf veya düz renk arka plan.
    - Çözünürlük (`512`, `1024`, `2048`, `4096` veya özel) ve format (`PNG` / `SVG`).
    - **`Export Coordinate Metadata (.json)`** kutucuğu: `minX`, `maxX`, `minZ`, `maxZ`, `widthPx`, `heightPx`, `pixelsPerMeter`, `rotationDeg` değerlerini çıkarır.
- **Sağ Önizleme Sütunu:**
  - Canlı Ortografik Önizleme kutusu, boyut/ölçek özeti ve altta `Refresh Preview`, `Cancel`, `Export Minimap` butonları.