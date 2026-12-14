# Discord.js v14 Bot — Proje Özeti

## 1. Proje Hakkında

Discord.js v14 ve Node.js ESM (`"type": "module"`) üzerine kurulu, sıfırdan başlatılabilir bir Discord bot iskeletidir. Amacı hazır bir bot sunmak değil; komut, etkinlik ve etkileşim yönetimi için denemiş, genişletilebilir bir altyapı sağlamaktır. Şu an `/ping` ve `/help` olmak üzere iki komutla gelir; geri kalan her şey modüler olarak eklenmeye hazır.

---

## 2. Dosya Yapısı

```
new/
├── package.json               # ESM modülü, bağımlılıklar ve npm scriptleri
├── .env.example               # Ortam değişkenleri şablonu
├── .gitignore                 # Node.js standart gitignore
├── ecosystem.config.cjs       # PM2 production yapılandırması
├── LICENSE                    # ISC lisansı
├── README.md                  # Kurulum ve kullanım kılavuzu
├── PROJE_OZETI.md             # Bu dosya — proje dokümantasyonu
└── src/
    ├── index.js               # Ana giriş noktası
    ├── config/
    │   └── config.js          # Ortam değişkeni doğrulama ve yapılandırma
    ├── handlers/
    │   ├── commandHandler.js  # Dinamik slash command yükleyici
    │   ├── deployCommands.js  # REST komut dağıtım betiği
    │   ├── eventHandler.js    # Dinamik etkinlik yükleyici
    │   └── componentHandler.js# Button/Select/Modal kayıt defteri
    ├── commands/
    │   └── utility/
    │       ├── ping.js        # /ping — gecikme ölçümü
    │       └── help.js        # /help — otomatik güncellenen komut listesi
    ├── database/
    │   ├── db.js              # SQLite bağlantısı + sorgu yardımcıları
    │   ├── migrate.js         # Sürümlenmiş migration runner
    │   └── guildSettings.js   # Sunucu bazlı key-value ayar deposu
    ├── events/
    │   ├── client/
    │   │   └── ready.js       # ClientReady etkinliği
    │   └── interaction/
    │       └── interactionCreate.js  # Teklâmlı etkileşim yönlendirici
    └── utils/
        ├── logger.js          # Renkli yapılandırılmış konsol logger
        └── embedBuilder.js    # Standart embed fabrika fonksiyonları
```

---

## 3. Dosya Bazlı Açıklamalar

### 3.1 `package.json`

- `"type": "module"` olarak ayarlanmış ESM modülü
- Bağımlılıklar: `discord.js` (`^14.14.1`), `dotenv` (`^16.3.1`) — `Collection` discord.js üzerinden kullanılır, ek bağımlılık yoktur
- Scriptler:
  - `start` — Botu production modunda başlatır (`node src/index.js`)
  - `dev` — Dosya izleme modunda başlatır (`node --watch src/index.js`)
  - `deploy` — Slash komutlarını Discord'a dağıtır; `-- --global` ile dev modda global dağıtım zorlanabilir

### 3.2 `src/index.js`

Botun ana giriş noktası. Sorumlulukları:

- **Discord Client oluşturma**: `GatewayIntentBits.Guilds`, `GuildMessages`, `MessageContent` intentleri ile
- **Komut ve etkinlik yükleme**: `loadCommands()` ve `loadEvents()` await edilerek çağrılır
- **Discord girişi**: `client.login(config.token)` ile oturum açar
- **Global hata yakalayıcıları**: `unhandledRejection`, `uncaughtException`, `client.on('error')` ve `client.on('warn')`
- **Graceful Shutdown**: `SIGINT` ve `SIGTERM` sinyallerinde `client.destroy()` çağrılarak temiz çıkış yapılır

### 3.3 `src/config/config.js`

- `dotenv` ile `.env` dosyasını yükler
- **Fail-fast doğrulama**: `DISCORD_TOKEN` ve `CLIENT_ID` zorunludur; eksikse işlem `exit 1` ile sonlanır
- Placeholder token koruması: token hâlâ `.env.example` şablon değeriyse başlatılmaz
- Tüm değerler trim edilir; `.env`'de yanlışlıkla oluşan boşluklar token'ı bozamaz
- Yapılandırma nesnesi:
  - `token` — Discord bot tokeni
  - `clientId` — Uygulama (client) ID'si
  - `ownerId` — Bot sahibi ID'si (dev-only komutlar için)
  - `devGuildId` — Geliştirme sunucusu ID'si (opsiyonel)
  - `nodeEnv` — `development` veya `production`
  - `isDev` — Geliştirme modu bayrağı

### 3.4 `src/handlers/commandHandler.js`

- `src/commands/` dizinini recursive olarak tarar, tüm `.js` dosyalarını `Promise.all` ile paralel yükler
- Windows uyumluluğu için dinamik importlar `pathToFileURL()` ile `file://` URL'ine çevrilir
- `src/` dizini `import.meta.url` üzerinden çözülür; betiğin hangi klasörden çalıştırıldığından bağımsızdır
- Yüklenen her komutta doğrulama yapılır: `data` ve `execute` zorunludur, eksikse dosya net bir log ile reddedilir ve bot çökmez
- Aynı ada sahip ikinci komut dosyası `warn` ile raporlanır
- Komutlar `Collection` yapısında, anahtar olarak komut adı kullanılarak saklanır
- `getCommandData()` — REST dağıtımı için tüm komut verilerini dizi olarak döndürür

### 3.5 `src/handlers/deployCommands.js`

- Discord REST API üzerinden slash komutlarını dağıtır; dağıtımdan önce komut modülleri yüklenir
- **İki mod destekler**:
  - **Development**: `DEV_GUILD_ID` tanımlıysa ve `NODE_ENV=development` ise komutlar sadece o sunucuya dağıtılır (anlık)
  - **Production**: Komutlar global olarak dağıtılır (Discord tarafında 1 saate kadar gecikme olabilir)
- `--global` bayrağı dev modda bile global dağıtımı zorlar
- Beklenmeyen hatalarda `exit 1` ile çıkar
- `npm run deploy` ile çalıştırılır

### 3.6 `src/handlers/eventHandler.js`

- `src/events/` dizinini recursive olarak tarar, importları topluca bekler
- Her etkinlik dosyasından `name`, `once`, `execute` özelliklerini çıkarır
- `once: true` ise `client.once()`, değilse `client.on()` ile kaydeder
- `client` örneği execute fonksiyonuna ikinci argüman olarak iletilir

### 3.7 `src/handlers/componentHandler.js`

- İnteraktif komponentler için kayıt defteri:
  - `buttons` / `selectMenus` / `modals` — customId → handler eşlemeleri
- Kayıt fonksiyonları: `registerButton`, `registerSelectMenu`, `registerModal`
- `resolveHandler()` — önce tam eşleşme, bulunamazsa prefix eşleştirmesi ile handler bulur (örneğin `settings:lang` → `settings:` handler'ı). Etkileşim yönlendiricisi bu fonksiyonu kullanır.

### 3.8 Komutlar (`src/commands/utility/`)

**`ping.js`** — `/ping` komutu. Metadata yapısı tüm komutlar için standarttır:

| Özellik | Değer / Açıklama |
|---|---|
| `data` | `SlashCommandBuilder` — komut tanımı |
| `cooldown` | `3` saniye |
| `category` | `Utility` |
| `devOnly` | `false` |
| `userPermissions` / `botPermissions` | `[]` (boş) |
| `execute` | Komut mantığı |

**Komut işleyişi:**
1. Yanıt erteleştirilir (`deferReply`)
2. WebSocket heartbeat (`client.ws.ping`) ölçülür; ilk heartbeat öncesi "Measuring..." gösterilir
3. Roundtrip gecikmesi `interaction.createdTimestamp` üzerinden hesaplanır
4. İşlem süresi (`process.uptime()`) biçimlendirilir (`1h 23m 45s`)
5. `success` embed'i ile sonuç gönderilir

**`help.js`** — `/help` komutu. Komut listesini canlı komut kayıt defterinden okur; yeni eklenen her komut listeye ve otomatik tamamlamaya otomatik olarak dahil olur.

- `/help` — tüm komutlar kategoriye göre gruplanmış olarak listelenir
- `/help command:<ad>` — tek komutun detayı: açıklama, kategori, cooldown, gerekli izinler; devOnly ise erişim uyarısı. Detay görünümü ephemeral'dır
- `command` seçeneği autocomplete desteklidir (`autocomplete` export'u üzerinden)

### 3.9 `src/events/client/ready.js`

- `name`: `ready`, `once`: `true`
- Bot tag ve sunucu sayısı konsola yazdırılır
- Başlangıç durumu ayarlanır: `ActivityType.Listening` ile "/ping dinleniyor", çevrimiçi status

### 3.10 `src/events/interaction/interactionCreate.js`

Tüm Discord etkileşimlerini tek bir noktadan yönlendiren merkezi router. Komut koleksiyonu ve komponent kayıt defterleri doğrudan import edilir.

**Desteklenen etkileşim türleri:**
- `ChatInputCommand` — Slash komutlar
- `Autocomplete` — Komut otomatik tamamlama
- `Button` — Buton etkileşimleri
- `StringSelectMenu` — Seçim menüleri
- `ModalSubmit` — Modal gönderimleri

**Özellikler:**
- **Yetki kontrolü**: Kullanıcı ve bot Discord izinleri kontrol edilir (eksikse ephemeral hata mesajı); DM etkileşimlerinde `inGuild()` guard'ı sayesinde çökme olmaz
- **Cooldown yönetimi**: Komut ve kullanıcı bazında izlenir; kayıtlar sona erme zamanı saklar, temizleme intervali yalnızca süresi geçmiş girişleri siler (uzun cooldown'lar aşılamaz, memory leak olmaz)
- **Dev-only kısıtlaması**: `devOnly: true` komutlar sadece `config.ownerId` için
- **Error boundaries**: Her seviyede try/catch; kullanıcıya embed ile hata bildirimi
- **Komponent yönlendirme**: `resolveHandler()` ile tam eşleşme + prefix eşleştirmesi

### 3.11 `src/utils/logger.js`

Renkli, zaman damgalı konsol logger:

| Seviye | Renk | Kullanım |
|---|---|---|
| `INFO` | Yeşil | Genel bilgi mesajları |
| `WARN` | Sarı | Uyarılar |
| `ERROR` | Kırmızı | Hatalar |
| `DEBUG` | Cyan | Hata ayıklama |

- Her log: `[Zaman Damgası] [SEVIYE] [Bağlam] Mesaj` formatında
- Dışa aktarılan fonksiyonlar: `log`, `info`, `warn`, `error`, `debug`

### 3.12 `src/utils/embedBuilder.js`

Standart embed üreteci fabrika fonksiyonları:

| Fonksiyon | Renk | Kullanım |
|---|---|---|
| `success()` | Yeşil (`0x57F287`) | Başarılı işlemler |
| `error()` | Kırmızı (`0xED4245`) | Hata mesajları |
| `warn()` | Sarı (`0xFEE75C`) | Uyarılar |
| `info()` | Mor (`0x5865F2`) | Genel bilgilendirme |

- Tüm embedler otomatik timestamp ve özelleştirilebilir footer ile oluşturulur
- `createEmbed()` temel fonksiyondur; `fields` dizisini de destekler, diğerleri üzerine kuruludur

### 3.13 Veri Katmanı (`src/database/`)

SQLite üzerinde çalışan kalıcı depolama katmanı. `better-sqlite3` sürücüsü kullanılır; sunucu kurulumu gerektirmez, veritabanı dosyası (`data/bot.db`) ilk çalıştırmada otomatik oluşur ve `data/` klasörü gitignored'dır.

**`db.js`** — Bağlantı katmanı:
- WAL modu, foreign key zorlaması, 5 sn busy timeout
- `initDatabase()` / `getDatabase()` — tek paylaşılır bağlantı; başlatılmadan önce çağrılırsa hatayı açıkça fırlatır
- `run()`, `get()`, `all()` — parametreli (placeholder'lı) ince sorgu yardımcıları
- `closeDatabase()` — graceful shutdown'da çağrılır

**`migrate.js`** — Sürümlenmiş migration runner:
- `MIGRATIONS` listesindeki her kayıt bir kez, kendi transaction'ı içinde çalışır; `migrations` tablosunda takip edilir
- Idempotenttir: ikinci çağrı hiçbir şey yapmaz
- Mevcut tablolar: `guild_settings` (guild_id + key birincil anahtarlı key-value deposu), `users` (xp/level/balance temeli, level ve ekonomi sistemleri için)
- Yeni şema değişikliği = listeye yeni kayıt; uygulanmış kayıt asla düzenlenmez

**`guildSettings.js`** — Sunucu ayarları için tip güvenli yardımcılar:
- Değerler JSON metni olarak saklanır; string, sayı, boolean, dizi ve nesne güvenle dolaşır
- `getGuildSetting(guildId, key, default)`, `setGuildSetting(guildId, key, value)` (null = sil), `getAllGuildSettings(guildId)`
- Bozuk değer okunursa çökmek yerine varsayılan döner

Bağlantı, komutlar yüklenmeden önce `index.js` içinde açılır; `SIGINT`/`SIGTERM` ve `uncaughtException` akışlarında kapatılır.

### 3.14 `.env.example`

| Değişken | Zorunlu | Açıklama |
|---|---|---|
| `DISCORD_TOKEN` | Evet | Discord bot tokeni |
| `CLIENT_ID` | Evet | Uygulama/client ID'si |
| `DEV_GUILD_ID` | Hayır | Geliştirme sunucusu ID'si (guild-specific deploy) |
| `NODE_ENV` | Hayır | `development` veya `production` (varsayılan: `development`) |
| `OWNER_ID` | Hayır | Bot sahibi ID'si (dev-only komutlar için) |

### 3.15 `ecosystem.config.cjs`

PM2 process manager yapılandırması:

- `name`: `discord-bot`, `script`: `src/index.js`
- `cwd`: `__dirname` — config düzenlemeye gerek olmadan her yerden başlatılabilir
- `instances`: `1`, `exec_mode`: `fork`
- `max_restarts`: `10`, `min_uptime`: `10s`, `max_memory_restart`: `1G`
- Log dosyaları: `logs/err.log`, `logs/out.log`, `logs/combined.log`

---

## 4. Mimari İlkeler

| İlke | Uygulama |
|---|---|
| **Modülerlik** | Komutlar, etkinlikler ve komponentler kendi klasöründe, dinamik olarak yüklenir |
| **ESM** | Tüm dosyalar `.js` uzantılı ESM modülü olarak yazılmıştır |
| **Fail Fast** | Eksik/placeholder ortam değişkeni varsa bot başlatılmaz |
| **CWD Bağımsızlığı** | Loader'lar yolları `import.meta.url` üzerinden çözer |
| **Graceful Shutdown** | `SIGINT`/`SIGTERM` ile client temizlenir ve işlem çıkar |
| **Error Boundaries** | Her etkileşim ve komut try/catch içindedir |
| **Zero Bloat** | Veritabanı, prefix komutu veya gereksiz örnek komut yok |
| **JSDoc** | Tüm fonksiyonlar JSDoc yorumları ile belgelenmiştir |

---

## 5. Kurulum ve Çalıştırma

```bash
# 1. Bağımlılıkları yükle
npm install

# 2. Ortam değişkenlerini ayarla
cp .env.example .env
# .env dosyasını düzenle: DISCORD_TOKEN, CLIENT_ID vb.

# 3. Slash komutlarını dağıt
npm run deploy

# 4. Botu başlat (development)
npm run dev

# Ya da production:
npm start
```

---

## 6. Gelecek İçin Hazırlık

Yeni komut eklemek için:
1. `src/commands/<kategori>/<komut>.js` dosyası oluştur
2. `data`, `cooldown`, `category`, `devOnly`, `userPermissions`, `botPermissions`, `execute` dışa aktar
3. Komut otomatik olarak keşfedilir, `/help` listesine ve autocomplete'e dahil olur

Yeni etkinlik eklemek için:
1. `src/events/client/` veya `src/events/interaction/` altında dosya oluştur
2. `name`, `once`, `execute` dışa aktar
3. Etkinlik otomatik olarak kaydedilir

Yeni button/select/modal eklemek için:
1. `componentHandler.js` üzerinden `registerButton`, `registerSelectMenu` veya `registerModal` ile kaydet
2. `interactionCreate.js` tam eşleşme ve prefix eşleştirmesiyle yönlendirir

---

## 7. Geliştirme Notları

İlk kurulumun ardından kod tabanı baştan gözden geçirildi. Bu süreçte yakalanan başlıca sorunlar ve yapılan çalışmalar:

- **Deploy betiği**: Komut modülleri yüklemeden REST çağrısı yapıyordu; koleksiyon boş kaldığından dağıtım gerçekleşmiyordu. Dağıtımdan önce `loadCommands()` çalıştırılacak şekilde düzeltildi.
- **Etkileşim yönlendiricisi**: `interactionCreate` bir `handlers` nesnesi bekliyordu ama etkinlik yükleyicisi yalnızca `client` gönderiyordu; tüm slash komutları ilk çağrıda çöküyordu. Handler'lar artık doğrudan import ediliyor.
- **Windows import sorunu**: `import()` fonksiyonuna mutlak Windows yolu verildiğinde ESM loader `file://` URL beklediği için çöküyordu. Importlar `pathToFileURL()` üzerinden yapılıyor.
- **Yükleyici yarışı**: `loadCommands`/`loadEvents` dinamik importları beklemeden sonuçlanıyordu; "Loaded 0 commands" loglanabiliyordu. Her iki yükleyici `Promise.all` ile tüm importları bekleyen gerçek asenkron fonksiyonlara dönüştürüldü.
- **Cooldown bypass**: Temizleme intervali kayıtları sabit 6 saniyede sildiği için uzun cooldown'lu komutlar aşılabiliyordu. Kayıtlar artık sona erme zamanı tutuyor; temizleme sadece süresi geçmiş girişlere dokunuyor.
- **Embed alanları**: `createEmbed` `fields` seçeneğini yok sayıyordu; `/ping` çıktısında metrik satırları görünmüyordu. Düzeltildi.
- **Gecikme ölçümü**: Roundtrip hesabı anlık yapıldığı için sürekli ~0ms dönüyordu. `interaction.createdTimestamp` üzerinden ölçülüyor; ilk heartbeat öncesi anlamlı bir metin gösteriliyor.
- **DM güvenliği**: Yetki kontrolleri `inGuild()` guard'ı ile sarıldı; DM'de `member`/`guild` referansları null olduğu için çökme yaşanıyordu.
- **Diğer**: `resolveHandler` prefix eşleştirmesi etkileşim yönlendiricisine bağlandı, `OWNER_ID` config'e taşındı, presence tipi doğru enum'a (`ActivityType.Listening`) çevrildi, kullanılmayan importlar temizlendi, komut dosyaları için startup doğrulaması (eksik `execute`, duplicate ad) eklendi, PM2 `cwd` placeholder'ı `__dirname` ile değiştirildi, ISC LICENSE eklendi.
- **Veri katmanı**: SQLite (`better-sqlite3`, WAL modu) bağlantısı, sürümlenmiş migration runner ve sunucu bazlı key-value ayar deposu eklendi. `guild_settings` tablosu ilerideki tüm ayar okuyan sistemlerin (log kanalı, autorole, dil, prefix) temelini oluşturuyor; `users` tablosu da seviye ve ekonomi için hazır. Bağlantı açılışta en önce kurulur, graceful shutdown ve çökme akışlarında düzgün kapatılır.

## 8. Yol Haritası

Altyapının üzerine eklenmesi planlanan sistemler (öncelik sırasına göre):

1. **Sunucu ayarları (guild settings)** — `guild_settings` deposunu okuyan `/settings` yönetim komutu ve ayarları kullanan ilk özellikler
2. ~~Veri katmanı~~ — **Tamamlandı**: SQLite (better-sqlite3) + migration runner + guild settings yardımcıları
3. **Moderasyon** — `/kick`, `/ban`, `/timeout`, `/purge` ve audit log entegrasyonu
4. **Sunucu log sistemi** — mesaj silme/düzenleme, üye giriş/çıkış, rol değişimlerinin loglanması
5. **Karşılama & otomatik rol** — yeni üye embed'i ve autorole (ayar deposunu kullanacak)
6. **Level/XP sistemi** — mesaj bazlı XP, seviye atlama duyurusu (`users` tablosu hazır)
7. **Ticket sistemi** — buton tabanlı destek talepleri (mevcut `componentHandler` bunun için hazır)
8. **Ekonomi** — bakiye, günlük ödül, transfer (`users` tablosu hazır)
9. **Docker & CI** — Dockerfile, docker-compose ve GitHub Actions ile otomatik kontrol
10. **Web paneli** — Express + OAuth2 ile sunucu ayarlarını yönetme arayüzü
