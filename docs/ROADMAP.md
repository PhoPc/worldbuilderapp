# Development Roadmap (ROADMAP.md)

Her faz tamamlandığında TypeScript derleme (`tsc --noEmit`) ve manuel test doğrulaması yapılmadan bir sonraki faza geçilmez.

---

## Phase 1: Proje İskeleti, Hub, Tema/Dil ve Ortak Menü
**Amaç:** Uygulamanın çalışan ana kabuğunu, başlangıç ekranını ve iki editörün boş yerleşim iskeletlerini mockup'lara birebir uygun kurmak.

- **Görevler:**
  1. Vite + React + TypeScript (`strict`) + Tailwind CSS + Zustand projesini `RULES.md` klasör yapısına göre kur.
  2. Tema sistemini (`Light` / `Dark`) ve çoklu dil altyapısını (`src/shared/i18n/en.json`, `tr.json`) oluştur.
  3. **Hub ekranını** (`01-hub-and-new-2d-map.jpg`) uygula: `New Project` (`2D Map`, `3D Level`), `Open Project`, `Preferences` (`Theme`, `Language`, `Default project folders`) ve `Recent Projects` listesi.
  4. **New 2D Map Resolution Modal** penceresini uygula: `Preset Resolutions`, `Add Custom Preset Resolution`, `Custom Resolution` ve `Create` akışı.
  5. Ortak **`Main` açılır menüsünü** ve **Settings Window** modalını (`02-main-menu-and-2d-export.jpg`) uygula.
  6. 2D ve 3D editörleri için mockup yerleşimlerine uygun boş panel iskeletlerini ve aralarındaki geçişi (Hub ↔ 2D ↔ 3D) bağla.
- **Doğrulama:** Hub'dan özel ölçü girilerek 2D editöre, doğrudan 3D Level'a geçilebilmeli; Light/Dark tema ve dil değişimi anlık çalışmalıdır.

---

## Phase 2: 2D Dünya Haritası — Tuval, Çoklu Katman, Fırça/Doku ve Yazı Aracı
**Amaç:** 2D editörün çizim, boyama, katman ve metin özelliklerini eksiksiz çalışır hale getirmek.

- **Görevler:**
  1. Özel piksel boyutlu 2D tuval, zoom (`+`/`-`, tekerlek), `Pan tool` (el aracı ve Space kısayolu) ve üst çubuktaki `Map Information` göstergesini kur.
  2. Sağ paneldeki **Color Ring** renk seçicisini oluştur.
  3. **Çoklu Katman (Layers)** panelini kur: Katman ekleme, silme, sıralama, görünürlük ve katman bazlı şeffaflık (`opacity`).
  4. **Brush** (fırça uçları, `opacity %`, `size px`), **Brush Texture** (`grass`, `rock` + `Add texture` ile dışarıdan PNG yükleme) ve **Eraser** araçlarını raster boya katmanlarına bağla.
  5. **Write Tool (`T`)** aracını ekle: Haritaya düzenlenebilir metin ekleme, `opacity`, `size`, `font` seçimi ve `Add font` (`.ttf`/`.otf`/`.woff2`) desteği.
  6. 2D editör için en az 50 adımlı `Undo / Redo` (`<-` / `->` ve `Ctrl+Z`/`Ctrl+Y`) geçmişini bağla.
- **Doğrulama:** Farklı katmanlarda dokulu fırçayla boyama, katman şeffaflığı değiştirme, özel font yükleyip metin ekleme ve geri alma hatasız çalışmalıdır.

---

## Phase 3: 2D Dünya Haritası — Stamp Sistemi, Seçim Araçları ve Esnek Export
**Amaç:** Stamp yerleştirme, tekli/kümeli boyutlandırma ve esnek oranlı dışa aktarmayı tamamlamak.

- **Görevler:**
  1. **Stamp Lib** panelini ve **`Add Stamps`** (çoklu PNG yükleme) özelliğini kur; `test-assets/stamps/` dosyalarıyla doğrula.
  2. **Stamp Tool** ile haritaya bağımsız nesne olarak stamp yerleştirme özelliğini uygula.
  3. **Selection Tools** grubunu uygula:
     - `Single Stamp`: Tekli seçim, taşıma, döndürme, büyütüp küçültme.
     - `Multi Select` ve `Square` (kutu seçimi): Birden fazla stamp/metni grup halinde seçip toplu taşıma ve ölçeklendirme.
     - `Lasso`: Serbest çizimle nesne veya alan seçimi.
  4. **2D Export Options** modalını (`02-main-menu-and-2d-export.jpg`) tam işlevsel olarak uygula:
     - Canlı önizleme ve orijinal/hedef boyut bilgisi.
     - `Width`/`Height`, `Lock Ratio`, `Percentage Scaling (%)`.
     - `Fit Mode` (`Stretch`, `Crop`, `Fit`) ve `Resampling` (`Soft`, `Sharp`).
     - `Export Scope` (`All Canvas`, `Just Filled Area`, `Selected Area`), `Export Content` (`All Layers` / `Layer Selection`).
     - `Transparent Background`, format (`PNG`/`JPG`/`WebP`), kalite/lossless, tahmini dosya boyutu ve dosya indirme/kaydetme.
- **Doğrulama:** Kümeli seçilen stamp'lar bozulmadan büyütülüp küçültülebilmeli; `Lock Ratio` kapalıyken `Stretch` modunda sıkıştırılmış/genişletilmiş PNG çıktısı canlı önizlemeyle birebir eşleşmelidir.

---

## Phase 4: 3D Bölüm Editörü — Sahne, Hazır Şekiller, Grid Snap ve Dokular
**Amaç:** 3D bölüm bloklama (greybox) ve doku atama iş akışını kurmak.

- **Görevler:**
  1. Three.js 3D sahnesini (Y-up, 1 birim = 1m), metre ızgarasını, temel ışıklandırmayı ve sağ üstteki **`Cam Rotation`** gizmosunu (`04-3d-level-editor.jpg`) kur.
  2. Sol paneldeki **Transform Tools** (`Select`, `Move`, `Rotate`, `Scale`) ve 3D Transform Gizmo etkileşimini uygula.
  3. Üst çubuktaki **`Snap`** anahtarı ile **`Step Scale` (m)** girişini taşıma/ölçekleme işlemlerine bağla.
  4. **3D Objects** hazır şekil üreticilerini ekle: Küp, Silindir/Küre, Üçgen Prizma, Zemin Düzlemi + `Duplicate`/`Delete`/`Focus` yardımcı araçları.
  5. Sağ paneldeki **Inspector** bölümünü uygula: `Object Location (X,Y,Z)`, `Scale (X,Y,Z)`, `Rotation (deg)`, `Selected Object Texture` ve `Minimap Tag` (`Wall`, `Cover`, `Floor`, `Door`, `Ceiling`, `Custom`).
  6. **Textures** kütüphanesini (`Grass`, `Sand`, `Brick` + özel doku ekleme `+`) ve world-space tekrarlayan UV sistemini uygula.
  7. 3D editör için `Undo / Redo` geçmişini bağla.
- **Doğrulama:** `0.5m` grid snap ile duvar/siper yerleştirme, Inspector'dan ölçü değiştirme ve doku atama işlemlerinde UV esnemesi veya konsol hatası olmamalıdır.

---

## Phase 5: 3D Bölüm Editörü — Custom Objects, 3D Export ve Mini Harita Üreticisi
**Amaç:** Harici 3D model içe aktarma, 3D sahne çıktısı ve bölümden otomatik mini harita üretimini tamamlamak.

- **Görevler:**
  1. `.glb` ve `.obj` dosya yükleyicisini oluştur; içe aktarılan modeller için otomatik thumbnail render edip sağ alttaki **Custom Objects** rafına (`Add Object`) ekle.
  2. Raftaki modellerin tıklama veya sürükle-bırak ile sahneye örnek (instance) olarak eklenmesini ve `test-assets/models/` dosyalarıyla doğrulanmasını sağla.
  3. **`Export 3D Scene`** işlevini uygula (GLTFExporter ile tek parça `.glb` ve isteğe bağlı obje yerleşim `.json` çıktısı).
  4. **`Export Minimap`** modalını ve offscreen `OrthographicCamera` render motorunu uygula:
     - Canlı ortografik önizleme, kadraj (`Auto-Fit` / `Custom`), `Min Y / Max Y` yükseklik kesiti ve döndürme.
     - Render modları (`Tactical`, `Top-Down Shaded`, `B&W Mask`), `Minimap Tag` bazlı görünürlük/renk ayarları ve grid katmanı.
     - `PNG` / `SVG` görsel çıktısı ve opsiyonel `.json` dünya-piksel koordinat eşleme dosyası.
- **Doğrulama:** Tavan (`Ceiling`) etiketi gizliyken duvar ve siperler net ayrışan bir mini harita PNG + JSON metadata dosyasıyla birlikte üretilmeli; silinen 3D objelerde GPU bellek sızıntısı olmamalıdır.

---

## Phase 6: Proje Kayıt/Açma, Kalıcılık ve Masaüstü Paketleme Hazırlığı
**Amaç:** Uygulamayı günlük kullanıma hazır, güvenilir bir araca dönüştürmek.

- **Görevler:**
  1. 2D ve 3D projeler için versiyonlu (`schemaVersion`) tam Kaydet / Farklı Kaydet (`Save` / `Save As...`) ve Aç (`Open`) sistemini (kullanıcı stamp'ları, fırça/3D dokuları, fontlar ve custom 3D modelleri koruyacak şekilde `.zip`/paket veya gömülü formatta) tamamla.
  2. Hub'daki `Recent Projects`, `Preset Resolutions` ve `Default project folders` ayarlarının oturumlar arası kalıcılığını doğrula.
  3. Tüm klavye kısayollarını, hata mesajlarını (geçersiz dosya, büyük model uyarısı) ve performans/GPU bellek temizliğini denetle.
  4. İsteğe bağlı masaüstü derleme için Electron veya Tauri yapılandırma dosyasını ve derleme komutlarını ekle.
- **Doğrulama:** Kaydedilen bir 2D harita ve 3D bölüm projesi uygulama yeniden başlatıldıktan sonra eksiksiz açılabilmeli; tüm faz testleri hatasız geçmelidir.