# Project Rules & Architectural Guidelines

Bu dosya, 2D Dünya Haritası Editörü ve 3D Bölüm Tasarımı + Mini Harita Üreticisi uygulamasının geliştirme sürecinde uyulması zorunlu teknik kuralları ve mimari sınırları tanımlar.

---

## 1. Teknoloji Yığını (Tech Stack)
- **Framework & Dil:** React + TypeScript (`strict: true` zorunlu) + Vite.
- **Stil & Tema:** Tailwind CSS. CSS değişkenleri üzerinden hem **Light** hem **Dark** tema tam desteklenir; sabit renk kodları (hardcoded hex) yerine tema token'ları kullanılır.
- **Çoklu Dil (i18n):** Tüm arayüz metinleri `src/shared/i18n/` altındaki sözlük dosyalarından (`en.json`, `tr.json`) okunur; bileşen içine doğrudan metin gömülmez.
- **Durum Yönetimi (State):** Zustand (Hub/Preferences, 2D Editör ve 3D Editör için ayrı bağımsız store'lar).
- **2D Motoru:** Konva.js (`react-konva`) + piksel/dokulu fırça boyama ve export işlemleri için Offscreen/HTML5 Canvas.
- **3D Motoru:** Three.js (`@react-three/fiber` + `@react-three/drei`).
- **Dosya & Depolama Soyutlaması:** Proje kayıt, son projeler ve varsayılan 2D/3D proje klasörleri `src/shared/storage/` servisi üzerinden yönetilir (tarayıcı geliştirmesinde File System Access API / IndexedDB, Electron/Tauri paketlemesinde native dosya sistemi uyumlu).

---

## 2. Dizin Yapısı ve Modül İzolasyonu
2D Dünya Haritası Editörü ve 3D Bölüm Editörü **iki ayrı çalışma alanıdır**. Birinin sahne mantığı, motoru veya store'u diğerinden kesinlikle import edilemez.

    src/
    ├── app/                  # Ana yönlendirme (Hub, 2D Editor, 3D Editor) ve tema/dil sağlayıcıları
    ├── shared/               # Ortak UI (MainMenu, SettingsModal, Toolbar, Modal), i18n, storage, ortak tipler
    ├── features/
    │   ├── hub/              # Başlangıç ekranı, Recent Projects, Yeni 2D Çözünürlük Preset modalı
    │   ├── map2d/            # 2D Dünya Haritası Editörü (tamamen izole)
    │   │   ├── canvas/       # Çoklu katman yöneticisi, fırça/doku motoru, stamp/yazı düğümleri, seçim (lasso/square)
    │   │   ├── export/       # Esnek oranlı (Stretch/Crop/Fit) export motoru ve canlı önizlemeli modal
    │   │   ├── panels/       # Üst bilgi çubuğu, sol araçlar, sağ Color Ring / Brush Texture / Stamp Lib / Layers
    │   │   └── store/        # 2D editöre özel Zustand store ve Undo/Redo geçmişi
    │   └── level3d/          # 3D Bölüm Editörü (tamamen izole)
    │       ├── scene/        # Three.js sahnesi, Cam Rotation gizmosu, grid snap, transform kontrolleri
    │       ├── primitives/   # Hazır 3D şekil üreticileri (küp, silindir/küre, üçgen prizma, zemin)
    │       ├── textures/     # Dahili (Grass, Sand, Brick) ve kullanıcı eklemeli 3D doku/materyal yöneticisi
    │       ├── customAssets/ # .glb/.obj yükleyici, thumbnail üretici, Custom Objects rafı
    │       ├── minimap/      # Ortografik mini harita render motoru, kesit/etiket filtresi, JSON metadata
    │       ├── panels/       # Üst çubuk, sol araçlar, sağ Inspector / Textures / Custom Objects
    │       └── store/        # 3D editöre özel Zustand store ve Undo/Redo geçmişi

---

## 3. Kod Kalitesi ve Arayüz Sadakati
- **Dosya Boyutu Sınırı:** Hiçbir bileşen veya modül 300 satırı geçmemelidir. Karmaşıklaşan dosyalar mantık (`hooks/`, `utils/`, `engine/`) ve görünüm (`components/`) olarak ayrılır.
- **Tip Güvenliği:** `any` tipi kesinlikle yasaktır. Tüm proje şemaları, katman tipleri, araç durumları, export ayarları ve 3D obje etiketleri açık TypeScript arayüzleriyle tanımlanır.
- **UI ve Motor Ayrımı:** Canvas fırça/doku algoritmaları, lasso kırpma, görsel yeniden örnekleme, Three.js mesh/UV hesapları ve mini harita render mantığı React bileşenlerine gömülmez; saf TypeScript modülleri olarak yazılır.
- **Mockup Uyumu:** Panel yerleşimleri, araç grupları ve modal akışları `docs/mockups/` görsellerine ve `docs/SPEC.md` belgesine sadık kalır. Çizimlerde "fit them aesthetically" gibi not bulunan alanlar modern, hizalı ve dengeli editör düzeniyle uygulanır.

---

## 4. 2D Dünya Haritası Mimari Kuralları
- **Çoklu Katman (Multi-Layer) Sistemi:**
  - Kullanıcı birden fazla katman ekleyebilir, sıralayabilir, gizleyebilir ve her katmanın kendi şeffaflığını (`opacity`) ayarlayabilir.
  - **Raster (Boya) Katmanları:** Fırça, dokulu fırça (`Brush texture`) ve silgi darbelerini tutar.
  - **Nesne (Vector/Node) Katmanları:** PNG stamp'lar ve Write Tool ile eklenen metinler asla piksel katmanına kalıcı olarak gömülmez; her biri bağımsız nesne olarak seçilebilir, taşınabilir, döndürülebilir ve ölçeklenebilir.
- **Seçim Araçları:** Tekli stamp seçimi (`Single Stamp`), çoklu seçim (`Multi Select`), dikdörtgen kutu seçimi (`Square`) ve serbest kement seçimi (`Lasso`) desteklenir. Kümeli seçilen stamp'lar grup halinde orantılı veya serbest büyütülüp küçültülebilir.
- **Özel Font ve Doku Desteği:** Kullanıcı `.ttf`/`.otf`/`.woff2` font dosyalarını (`Add font`) ve PNG fırça dokularını (`Add texture`) çalışma zamanında `FontFace` / `ImageBitmap` API ile ekleyip kullanabilmelidir.
- **Esnek Export Motoru:** Canlı önizleme, oran kilidi, yüzdesel ölçekleme, uydurma modları (`Stretch`, `Crop`, `Fit`), örnekleme (`Bilinear/Bicubic`, `Nearest Neighbor`), kapsam (`All Canvas`, `Filled Area`, `Selected Area`), katman filtresi, şeffaf arka plan ve format (`PNG`, `JPG`, `WebP`) ayarları offscreen canvas üzerinde işlenir.

---

## 5. 3D Bölüm Editörü ve Mini Harita Kuralları
- **Koordinat ve Ölçek Standardı:** Tüm sahne **Y-yukarı (Y-up), sağ el kuralı** ve **1 birim = 1 metre** ölçeğiyle çalışır.
- **Grid Snap & Step Scale:** Üst çubuktaki `Snap` anahtarı açıkken taşıma ve boyutlandırma işlemleri `Step Scale` (varsayılan `0.5m`) adımlarına kilitlenir.
- **Doku (Texture) ve UV Ölçekleme:** `Grass`, `Sand`, `Brick` gibi dahili dokular ve kullanıcının yüklediği dokular objenin dünya boyutuna göre tekrarlanacak (world-space/repeat UV) şekilde uygulanır; duvar veya zemin uzatıldığında doku çirkin biçimde esnememelidir.
- **Custom Objects Sistemi:** `.glb` ve `.obj` dosyaları içe aktarıldığında proje varlık havuzuna alınır, otomatik önizleme (thumbnail) üretilir ve sağ alttaki **Custom Objects** rafına eklenir. Raftan eklenen örnekler geometriyi paylaşarak/klonlayarak performanslı şekilde sahneye yerleşir.
- **Semantik Etiketleme:** Her 3D obje Inspector üzerinden bir `Minimap Tag` alır (`wall`, `cover`, `floor`, `door`, `ceiling`, `custom`).
- **Mini Harita Üreticisi:** Ayrı bir offscreen `OrthographicCamera` ile yükseklik kesiti (`minY` - `maxY`), döndürme, render modu (Taktik / Shaded / Maske) ve etiket renk/görünürlük kurallarına göre çıktı üretir; opsiyonel `.json` dünya-piksel koordinat metadata dosyası oluşturur.

---

## 6. Performans, Bellek ve Veri Güvenliği
- **GPU Bellek Temizliği:** Silinen 3D objelerin, değişen dokuların ve offscreen render hedeflerinin `geometry.dispose()`, `material.dispose()`, `texture.dispose()` ve `renderer.dispose()` çağrıları eksiksiz yapılır.
- **Undo / Redo:** Hem 2D hem 3D editörde en az 50 adımlı Geri Al (`Ctrl+Z`) / İleri Al (`Ctrl+Y` / `Ctrl+Shift+Z`) geçmişi tutulur.
- **Versiyonlu Kayıt:** Proje dosyaları `schemaVersion` alanı içerir ve 2D/3D projeleri açıkça ayıran `projectType: "map2d" | "level3d"` etiketiyle kaydedilir.

---

## 7. Ajan Geliştirme Protokolü (Antigravity İş Akışı)
1. **Önce Oku, Sonra Planla:** Kod yazmadan önce `RULES.md`, `docs/SPEC.md`, `docs/ROADMAP.md` ve `docs/mockups/` klasöründeki 4 taslağı incele. Kısa bir uygulama planı sunup onay al.
2. **Faz Disiplini:** Tek seferde yalnızca `docs/ROADMAP.md` içindeki aktif fazın görevlerini uygula.
3. **İzolasyonu Koru:** Bir editörde çalışırken diğer editörün dosyalarına dokunma.
4. **Gerçek Dosyalarla Doğrula:** Stamp, fırça dokusu, 3D doku ve `.glb`/`.obj` import özelliklerini `test-assets/` klasöründeki gerçek dosyalarla test et.
5. **Teslim Kontrolü:** Her faz sonunda `tsc --noEmit` ve build kontrolünü çalıştır, konsol hatası olmadığını doğrula ve kısa teslim özeti sun.