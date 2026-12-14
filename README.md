# Discord.js v14 Bot Taslağı

Node.js ESM (`"type": "module"`) kullanan, üretim seviyesinde, yüksek ölçeklenebilir ve modüler bir Discord.js v14 bot taslağı. Kod tabanı temiz ve sade tutulmuştur — `/ping` ve kendini güncelleyen `/help` komutunu içerir — altta yatan mimari ise ilerideki genişlemeler için kurumsal düzeyde hazırdır.

## Özellikler

- **ESM Modülleri** — `"type": "module"` ile yerel ES modülleri
- **Dinamik Komut Yükleyici** — `src/commands/` altındaki slash komutlarını recursive olarak otomatik yükler; duplicate ad ve eksik `execute` doğrulaması yapar
- **Kendini Güncelleyen `/help`** — Komut kayıt defterinden canlı okur, tüm komutları kategoriye göre gruplu listeler; komut başına detay görünümü ve otomatik tamamlama içerir
- **Dinamik Etkinlik Yükleyici** — Client etkinliklerini `once`/`on` desteğiyle recursive olarak otomatik yükler
- **Komponent Yöneticileri** — Buton, seçim menüsü ve modal için `customId` prefix yönlendirmesiyle modüler handler'lar
- **Slash Komut Dağıtımı** — `npm run deploy` ile sunucuya özel (dev) veya global (prod) dağıtım
- **Cooldown Sistemi** — Komut ve kullanıcı bazında, bypass'a kapalı cooldown yönetimi
- **Yetki Kontrolleri** — Her komutta kullanıcı ve bot izni doğrulaması
- **Error Boundaries** — Her katmanda try/catch ve yapılandırılmış hata raporlama
- **Graceful Shutdown** — `SIGINT`/`SIGTERM` üzerinde düzgün temizlik
- **Global Hata Yakalayıcılar** — `unhandledRejection`, `uncaughtException` ve `client.on('error')`
- **Yapılandırılmış Logger** — Renk kodlu, zaman damgalı ve seviyeli konsol çıktısı
- **Embed Builder** — Standartlaştırılmış embed fabrikası (`success`, `error`, `warn`, `info`)
- **SQLite Veri Katmanı** — `better-sqlite3` ile kalıcı depolama: WAL modu, sürümlenmiş migration runner ve sunucu bazlı key-value ayar yardımcıları
- **PM2 Yapılandırması** — Üretim için hazır process manager ayarları
- **Katı Yapılandırma Doğrulaması** — Zorunlu env değişkenleri eksikse hızlıca başarısız olur

## Klasör Yapısı

```
src/
├── index.js                    # Ana giriş noktası, client kurulumu, graceful shutdown
├── config/
│   └── config.js               # Ortam değişkeni doğrulama ve yapılandırma
├── handlers/
│   ├── commandHandler.js       # Dinamik slash command yükleyici
│   ├── deployCommands.js       # REST komut dağıtım betiği
│   ├── eventHandler.js         # Dinamik etkinlik yükleyici (once/on)
│   └── componentHandler.js     # Buton/seçim/modal handler kayıt defteri
├── commands/
│   └── utility/
│       ├── help.js             # /help — kendini güncelleyen komut listesi
│       └── ping.js             # /ping slash komutu
├── database/
│   ├── db.js                   # SQLite bağlantısı + sorgu yardımcıları
│   ├── migrate.js              # Sürümlenmiş migration runner
│   └── guildSettings.js        # Sunucu bazlı key-value ayar deposu
├── events/
│   ├── client/
│   │   └── ready.js            # ClientReady etkinliği
│   └── interaction/
│       └── interactionCreate.js # Teklâmlı etkileşim yönlendirici
└── utils/
    ├── logger.js               # Yapılandırılmış, renk kodlu logger
    └── embedBuilder.js         # Standartlaştırılmış embed fabrikası
```

## Kurulum

1. **Depoyu klonlayın**
   ```bash
   git clone https://github.com/wastydev/wasty-taslak.git
   cd wasty-taslak
   ```

2. **Bağımlılıkları yükleyin**
   ```bash
   npm install
   ```

3. **Ortam değişkenlerini ayarlayın**
   ```bash
   cp .env.example .env
   ```
   `.env` dosyasını düzenleyin; `DISCORD_TOKEN`, `CLIENT_ID` ve opsiyonel olarak `DEV_GUILD_ID` değerlerini girin.

4. **Bir Discord uygulaması oluşturun**
   - [Discord Developer Portal](https://discord.com/developers/applications) adresine gidin
   - Yeni bir uygulama oluşturun
   - **Application ID** değerini `CLIENT_ID` alanına kopyalayın
   - **Bot Token** değerini `DISCORD_TOKEN` alanına kopyalayın
   - Şu Privileged Gateway Intent'leri etkinleştirin:
     - `SERVER MEMBERS INTENT`
     - `MESSAGE CONTENT INTENT`

5. **Slash komutlarını dağıtın**
   ```bash
   # Development (sunucuya özel, anında)
   NODE_ENV=development npm run deploy

   # Production (global, Discord tarafında 1 saate kadar gecikme olur)
   NODE_ENV=production npm run deploy

   # Development modundayken bile global dağıtımı zorla
   npm run deploy -- --global
   ```

## Botu Çalıştırma

### Development
```bash
npm run dev
```
Dosya değişikliklerinde otomatik yeniden başlatma için `node --watch` kullanır.

### Production
```bash
npm start
```

### PM2 ile (VPS için önerilir)
```bash
# PM2'yi global olarak yükleyin
npm install -g pm2

# Ecosystem config ile başlatın
pm2 start ecosystem.config.cjs --env production

# Logları görüntüleyin
pm2 logs discord-bot

# İzleme
pm2 monit
```

## Kullanılabilir Scriptler

| Script | Açıklama |
|--------|----------|
| `npm start` | Botu production modunda başlatır |
| `npm run dev` | Botu dosya izleyiciyle başlatır (development) |
| `npm run deploy` | Slash komutlarını Discord'a dağıtır (dev'de sunucuya, prod'da global) |
| `npm run deploy -- --global` | Ortamdan bağımsız olarak global dağıtımı zorlar |

## Veritabanı

Bot, SQLite veri katmanıyla gelir (`better-sqlite3`, WAL modu). Veritabanı dosyası `data/bot.db` yolunda bulunur ve ilk çalıştırmada otomatik oluşturulur — migration'lar idempotent şekilde uygulanır ve bir `migrations` tablosunda takip edilir.

- `src/database/db.js` — Bağlantı ve `run`/`get`/`all` sorgu yardımcıları
- `src/database/migrate.js` — Şemayı geliştirmek için `MIGRATIONS` listesine yeni bir kayıt ekleyin; uygulanmış bir migration'ı asla düzenlemeyin
- `src/database/guildSettings.js` — `getGuildSetting`, `setGuildSetting`, `getAllGuildSettings` yardımcıları. Değerler JSON olarak saklanır, dolayısıyla her serileştirilebilir değer güvenle dolaşır. Anahtara `null` atamak kaydı siler.

Bağlantı, komutlar yüklenmeden önce açılır ve graceful shutdown'da kapatılır.

## Yeni Komut Ekleme

1. `src/commands/<kategori>/` altında yeni bir dosya oluşturun (örn. `src/commands/moderation/kick.js`)
2. Şu özellikleri dışa aktarın:
   - `data` — Bir `SlashCommandBuilder` örneği
   - `cooldown` — Saniye cinsinden cooldown (opsiyonel, varsayılan 3)
   - `category` — Komut kategorisi metni
   - `devOnly` — Boolean, bot sahibiyle sınırlar
   - `userPermissions` — Gerekli Discord izinleri dizisi
   - `botPermissions` — Bot için gerekli Discord izinleri dizisi
   - `execute(interaction, client)` — Komutu çalıştıran async fonksiyon
   - `autocomplete(interaction, client)` — Opsiyonel otomatik tamamlama handler'ı

Komut yükleyici komutunuzu otomatik keşfeder ve kaydeder. `/help` komutu canlı komut kayıt defterinden okuduğu için her yeni komut listeye ve otomatik tamamlamaya ekstra bir iş yapmadan dahil olur.

> **Not:** `execute` fonksiyonu eksik olan veya geçersiz metadata dışa aktaran komutlar, ileride botu çökertmek yerine startup'ta net bir log mesajıyla reddedilir.

## Yeni Etkinlik Ekleme

1. `src/events/client/` veya `src/events/interaction/` altında yeni bir dosya oluşturun
2. Şunları dışa aktarın:
   - `name` — Etkinlik adı (örn. `ready`, `messageCreate`)
   - `once` — Boolean; `true` ise `client.on()` yerine `client.once()` kullanılır
   - `execute(...args, client)` — Etkinliği işleyen async fonksiyon

Etkinlik yükleyici etkinliğinizi otomatik kaydeder.

## Lisans

ISC Lisansı
