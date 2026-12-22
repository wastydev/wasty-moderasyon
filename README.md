# Moderasyon Botu

Discord.js v14 ve Node.js (ESM) ile yazılmış, tek sunucuya odaklı bir moderasyon botu. Ceza komutları, kalıcı case kaydı, kesintisiz audit logları, otomatik moderasyon ve uyarı eskalasyonu içerir. Tüm sunucu/rol/kanal ID'leri `.env` üzerinden yönetilir.

> **Sürüm 2.4.0** — DB-backed otomatik moderasyon ayarları (`/modconfig badwords-*` / `whitelist-*`), `/modstats` istatistik komutu, kesin (next-due) ceza zamanlayıcısı + 60 sn backstop, double-close koruması ve `npm run check`.

## Öne Çıkanlar

- 24 moderasyon komutu + `/ping`, `/help`, `/health` (toplam 27); her komut için yetki/hiyerarşi kontrolü
- Cezaların SQLite üzerinde kalıcı kaydı (`cases`), olay zaman çizelgesi (`case_events`), sayfalı ve filtreli geçmiş, tek case sorgusu
- Süreli cezaların restart sonrası da doğru şekilde sonlandırılması: en erken `expires_at` için unref'li kesin timer + 60 sn backstop taraması; manuel kapatılan case'ler için double-close koruması
- Ayrı kanallara ceza, mesaj, giriş-çıkış, ses ve sunucu logları
- Küfür, davet linki, link, mass-mention ve spam filtreleri; şüpheli hesap karantinası; raid alarmı
- Otomatik moderasyon bad words / whitelist kanalları DB override ile canlı (restart'sız) değiştirilebilir; override yoksa env varsayılanları geçerlidir
- `/modstats [period] [moderator]` ile yetkili ve ceza türüne göre istatistik (yalnız yetkililer)
- Uyarı eşiklerine bağlı otomatik timeout → kick → ban; `/unwarn` ile gerekçeli kaldırma ve `WARN_DECAY_DAYS` ile eski uyarıların eskalasyondan düşmesi
- Tek sunucu koruması: ana sunucu dışındaki etkileşimler yok sayılır, bot başka sunucuya eklenirse ayrılır
- Tüm embed'lerde marka footer'ı ve güvenli alan/kısaltma; bilinmeyen komut/bileşen ve deferred hata yanıtlarında güvenli embed akışı
- `/health` ile DB, migration, scheduler, log kanalı ve automod özeti
- Eksik yapılandırmanın açılışta raporlanması
- ESLint, Prettier, `node:test`, `npm run check` ve GitHub Actions CI

## Gereksinimler

- Node.js **22 veya üzeri**
- Bir Discord uygulaması ve bot token'ı
- SQLite (harici sunucu gerekmez; `better-sqlite3` dosya tabanlı çalışır)

## Kurulum

### 1. Bağımlılıklar

```bash
npm ci
```

### 2. Discord uygulaması

[Discord Developer Portal](https://discord.com/developers/applications) üzerinden bir uygulama oluşturun.

- **General Information → Application ID** değerini `CLIENT_ID` olarak kullanın.
- **Bot → Token** değerini `DISCORD_TOKEN` olarak kullanın.
- **Bot → Privileged Gateway Intents** altında şunları açın:
  - `SERVER MEMBERS INTENT`
  - `MESSAGE CONTENT INTENT`

### 3. Botu davet etme

Botu ana sunucunuza aşağıdaki izinlerle davet edin:

`Manage Server`, `Ban Members`, `Kick Members`, `Moderate Members`, `Manage Messages`, `Manage Channels`, `Manage Roles`, `Manage Nicknames`, `Read Message History`, `View Audit Log`, `Send Messages`, `Embed Links`

### 4. Ortam değişkenleri

```bash
cp .env.example .env
```

`.env` dosyasındaki zorunlu alanlar:

| Değişken | Açıklama |
|---|---|
| `DISCORD_TOKEN` | Bot token'ı |
| `CLIENT_ID` | Uygulama ID'si |
| `GUILD_ID` | Botun çalışacağı tek sunucunun ID'si |

Opsiyonel alanların tamamı `.env.example` içinde açıklanmıştır: roller, log
kanalları, otomatik moderasyon eşikleri ve ceza sistemi ayarları.

Karantina için `QUARANTINE_ROLE_ID` ayrı bir rol olarak tanımlanmalıdır. Boş
bırakılırsa geriye dönük uyumluluk için `MUTED_ROLE_ID` kullanılır; ancak bu
durumda `/unmute` karantinadaki bir hesabı yanlışlıkla açabilir. `/unmute`
ayrıca yalnızca aktif bir `mute` case'i varsa rolü kaldırır.

### 5. Komutları dağıtma

```bash
npm run deploy
```

Komutlar yalnızca `DEV_GUILD_ID || GUILD_ID` sunucusuna, guild komutu olarak dağıtılır. Global dağıtım yoktur.

### 6. Çalıştırma

```bash
npm run dev     # geliştirme (dosya izleme)
npm start       # production
```

## Scriptler

| Script | Açıklama |
|---|---|
| `npm start` | Botu production modunda başlatır |
| `npm run dev` | Dosya izlemeli development çalışması |
| `npm run deploy` | Slash komutlarını guild'e dağıtır |
| `npm test` | `node:test` testlerini çalıştırır |
| `npm run check` | lint + format:check + test zinciri |
| `npm run lint` | ESLint denetimi |
| `npm run format:check` | Prettier biçim denetimi |
| `npm run backup` | Tutarlı SQLite yedeği alır |

## Komutlar

| Komut | Açıklama |
|---|---|
| `/ban` | Kalıcı yasaklama; isteğe bağlı mesaj silme ve DM bildirimi |
| `/tempban` | Süreli yasaklama; süre dolunca otomatik kaldırılır |
| `/softban` | Yasakla + anında kaldır; son mesajları temizler |
| `/unban` | Yasak kaldırma (ID veya otomatik tamamlama) |
| `/kick` | Sunucudan atma |
| `/timeout` | Discord timeout (en fazla 28 gün) |
| `/untimeout` | Timeout kaldırma |
| `/mute` | `MUTED_ROLE_ID` ile rol bazlı susturma |
| `/unmute` | Aktif mute case'ini kapatıp susturmayı kaldırma; karantinayı açmaz |
| `/warn` | Uyarı kaydı, DM ve eskalasyon kontrolü |
| `/warnings` | Aktif uyarıları listeleme, tek tek kaldırma veya temizleme |
| `/unwarn` | Kullanıcının en yeni aktif uyarısını gerekçeli kaldırma (hiyerarşi kontrollü) |
| `/reason` | Bir cezanın sebebini güncelleme (loglanır, zaman çizelgesine yazılır) |
| `/case` | Tek ceza kaydının detayı ve olay zaman çizelgesi |
| `/modlogs` | Kullanıcının ceza geçmişi (sayfalı; tür, yetkili ve durum filtreli) |
| `/clear` | Toplu mesaj silme (kullanıcı/bot filtresi; zorunlu `confirm` onayı) |
| `/slowmode` | Kanal yavaş modu |
| `/lock` / `/unlock` | Kanalı gönderilere kapatma/açma |
| `/nickname` | Takma ad değiştirme veya sıfırlama |
| `/userinfo` | Hesap, üyelik, roller ve ceza özeti |
| `/banlist` | Sayfalı ban listesi |
| `/modstats [period] [moderator]` | Ceza istatistikleri: periyot (`all`/`7d`/`30d`) ve isteğe bağlı yetkili ID filtresi; yalnız yetkililer |
| `/modconfig [show\|badwords-list\|badwords-add\|badwords-remove\|whitelist-list\|whitelist-add\|whitelist-remove]` | Yapılandırma raporu; otomatik moderasyon bad words ve whitelist kanallarını listeler/ekler/kaldırır (yalnız bot sahibi) |
| `/health` | DB, migration, scheduler, log kanalı ve automod sağlık raporu (yalnız bot sahibi) |
| `/ping` | Gecikme ve çalışma süresi |
| `/help` | Komut listesi ve detay görünümü |

Moderasyon komutları `MODERATOR_ROLE_ID`, `ADMIN_ROLE_ID`, `Administrator` veya `Manage Server` yetkisiyle kullanılabilir. Ceza uygularken sunucu sahibi, botun kendisi, komutu kullanan kişi ve yetkiliden yüksek/eşit role sahip üyeler korunur.

## Log Kanalları

| Değişken | Kaydedilenler |
|---|---|
| `MOD_LOG_CHANNEL_ID` | Cezalar, manuel ban/kick, süre bitişleri, toplu mesaj silme |
| `MESSAGE_LOG_CHANNEL_ID` | Mesaj silme, düzenleme ve toplu silme özeti |
| `JOIN_LEAVE_LOG_CHANNEL_ID` | Giriş/çıkış, hesap yaşı, raid alarmı |
| `VOICE_LOG_CHANNEL_ID` | Ses kanalı katılma/ayrılma/taşınma, mute, deaf, yayın, kamera |
| `SERVER_LOG_CHANNEL_ID` | Takma ad ve rol değişimi, kanal/rol oluşturma ve silme |

Bir kanal tanımlı değilse ilgili log atlanır; bot çökmez ve aynı uyarıyı tekrarlamaz. Kanal/rol durumu açılışta ve `/modconfig` ile görülebilir.

## Otomatik Moderasyon

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `AUTOMOD_ENABLED` | `true` | Tüm filtreler |
| `AUTOMOD_LOG_CHANNEL_ID` | `MOD_LOG` | İhlal logları |
| `AUTOMOD_WHITELIST_CHANNEL_IDS` | — | Muaf kanallar |
| `AUTOMOD_BAD_WORDS` | — | Yasaklı kelimeler |
| `AUTOMOD_BLOCK_INVITES` | `true` | Discord davet linkleri |
| `AUTOMOD_BLOCK_LINKS` | `false` | Genel linkler |
| `AUTOMOD_MAX_MENTIONS` | `5` | Maksimum mention |
| `AUTOMOD_SPAM_COUNT` | `5` | Pencere başına mesaj sayısı |
| `AUTOMOD_SPAM_WINDOW_SECONDS` | `5` | Spam penceresi |
| `AUTOMOD_SPAM_TIMEOUT_MINUTES` | `10` | Spam timeout süresi |
| `AUTOMOD_ACCOUNT_AGE_DAYS` | `7` | Şüpheli hesap eşiği (`0` = kapalı) |
| `AUTOMOD_QUARANTINE` | `true` | Yeni hesabı `QUARANTINE_ROLE_ID` ile karantinaya al (boşsa `MUTED_ROLE_ID`) |
| `RAID_JOIN_THRESHOLD` | `10` | Raid alarmı katılım eşiği |
| `RAID_JOIN_WINDOW_SECONDS` | `60` | Raid alarmı penceresi |

Yetkililer, botlar, sunucu sahibi ve whitelist kanallar filtrelere takılmaz. Silme ihlalleri `automod` tipinde case açar; spam ayrıca normal bir `timeout` case'i oluşturur.

**DB override'ları:** `AUTOMOD_BAD_WORDS` ve `AUTOMOD_WHITELIST_CHANNEL_IDS` ortam değerleri varsayılan/fallback'tir. `/modconfig badwords-add|remove` ve `/modconfig whitelist-add|remove` (yalnız bot sahibi) `guild_settings` KV deposunda `automod.badWords` / `automod.whitelistChannelIds` override'larını yazar; her mesajda taze okunduğu için restart gerekmez. Sınırlar: en fazla 100 bad word (kelime başına 100 karakter) ve 50 whitelist kanal; değerler normalize edilir ve tekilleştirilir. Depolanmış bir liste boşsa env listesi yerine boş liste geçerli olur.

## Uyarı Eskalasyonu

| Değişken | Varsayılan | Aksiyon |
|---|---|---|
| `ESCALATION_TIMEOUT_AT` | `3` | Otomatik 1 saatlik timeout |
| `ESCALATION_KICK_AT` | `5` | Otomatik kick |
| `ESCALATION_BAN_AT` | `7` | Otomatik ban |
| `WARN_DECAY_DAYS` | `0` | Bu günden eski uyarılar eskalasyon sayımına girmez (`0` = kapalı) |

Eşikler, veritabanından türetilen kademe ile yalnızca bir kez uygulanır; ceza süresi dolsa bile aynı eşik tekrar tetiklenmez. `0` değeri ilgili aşamayı kapatır.

`/unwarn` en yeni aktif uyarıyı zorunlu gerekçeyle kaldırır, `case_events` zaman çizelgesine `removed` olayı yazar ve ceza loguna işler. `/warnings remove` ve `/warnings clear` da kaldırılan uyarılar için olay kaydı oluşturur.

## Veritabanı

SQLite (`better-sqlite3`, WAL modu). Dosya `data/bot.db` yolunda ilk çalıştırmada otomatik oluşur ve git tarafından izlenmez.

- `migrations` — uygulanan migration'lar (güncel: 6 migration; `006-guild-settings-lookup` `guild_settings` tablosunu guard'lar ve `(guild_id, key)` index'ini ekler)
- `guild_settings` — KV deposu (`guild_id`, `key`, `value` JSON, `updated_at`); otomatik moderasyon override'ları `automod.badWords` ve `automod.whitelistChannelIds` anahtarlarında tutulur
- `cases` — tüm ceza kayıtları: `id`, `guild_id`, `user_id`, `moderator_id`, `type`, `reason`, `duration_ms`, `expires_at`, `active`, `created_at`
- `case_events` — ceza zaman çizelgesi: `case_id`, `event_type` (`created`, `reason_updated`, `closed`, `removed`), `actor_id`, `detail`, `created_at`

Süreli cezalar **iki katmanlı** zamanlayıcıyla sonlandırılır: en erken gelecekteki `expires_at` için unref'li kesin `setTimeout` (işleme sonrası yeniden planlanır) ve 60 saniyelik backstop taraması. Açılışta restart'tan kalan vadesi geçmiş case'ler taranır. Manuel
`/unban`, `/untimeout` ve `/unmute` ilgili case'i kapattığı için zamanlayıcı
ikinci kez işlem yapmaz; `resolveCase` case'i DB'den yeniden okuyup aktif değilse no-op döner (double-close guard).

Tarama sırasında Discord geçici bir hata döndürürse case **kapatılmaz**;
bir sonraki taramada yeniden denenir. Böylece ağ hatası yüzünden süreli ban
kalıcı ban'a dönüşmez.

### Yedekleme

```bash
npm run backup
```

`VACUUM INTO` ile WAL veritabanının tutarlı bir kopyası `backups/` altına
yazılır. Varsayılan olarak en yeni 7 dosya saklanır. `DB_PATH`, `BACKUP_DIR`
ve `BACKUP_KEEP` ile yollar ve saklama sayısı değiştirilebilir. Günlük cron
veya PM2 zamanlayıcısı ile çalıştırılması önerilir.

## Proje Yapısı

```
src/
├── index.js
├── config/config.js
├── handlers/        # komut, event ve komponent yükleyicileri
├── managers/        # case, log, zamanlayıcı, automod
├── commands/        # moderation ve utility komutları
├── components/      # sayfalama butonları
├── database/        # SQLite bağlantısı ve migration'lar
├── events/          # client, guild, message, interaction
└── utils/           # env, süre, izin, ceza, karantina, yedek, logger, embed
scripts/             # backup-db.js
```

## Görsel Kimlik ve Etkileşim Standardı

- **Marka footer'ı:** Tüm embed'ler `src/utils/embedBuilder.js` üzerinden üretilir; footer `Moderasyon` markasıyla biter (`Case #0007 • Bot#0001 • Moderasyon` gibi). Renk paleti `EmbedColor` (`SUCCESS`, `ERROR`, `WARN`, `INFO`, `PRIMARY`, `ACCENT`, `NEUTRAL`) altında toplanır.
- **Güvenli alanlar:** Başlık ≤ 256, açıklama ≤ 4096, alan adı ≤ 256, alan değeri ≤ 1024, en fazla 25 alan; uzun sebepler ve açıklamalar `…` ile kısaltılır, boş alan değerleri `—` olur.
- **Yanıt akışı:** `src/utils/respond.js` yeni etkileşimde `reply`, deferred etkileşimde `editReply`, yanıtlanmış etkileşimde `followUp` kullanır.
- **Router davranışı:** Bilinmeyen slash komutu ve tanınmayan buton/menü/modal `customId`'si ephemeral uyarı embed'iyle yanıtlanır; komut veya bileşen handler hatası kullanıcıya genel hata embed'i döner, teknik detay yalnız loglara yazılır.
- **Pager ve moderasyon görünümleri:** Bilinmeyen pager işlemi uyarı embed'i döner; `/modlogs`, `/banlist` ve ceza embed'leri marka footer'ı ve kısaltılmış alanlar kullanır; `/help` ve `/ping` marka footer'lıdır.

## Testler

```bash
npm test
```

Node'un yerleşik test runner'ı (`node:test`) kullanılır (29 test dosyası /
122 test). Testler geçici bir SQLite dosyası oluşturur ve çalışma sonunda
temizler; embed fabrikası, router/pager uç durumları, moderasyon akışı,
case olay zaman çizelgesi (`case-events`), `/unwarn` + uyarı eskimesi
(`unwarn`), filtreli `/modlogs` (`modlogs`), `/health` (`health`),
DB-backed automod ayarları (`automod-settings`, `automod-db-settings`),
`/modconfig` alt komutları (`modconfig-automod`), `/modstats` (`modstats`) ve
kesin next-due zamanlayıcı + double-close (`scheduler-nextdue`) kapsanır.
Komut testleri `tests/helpers/fakeInteraction.js` yardımcısını kullanır.

```bash
npm run check
```

GitHub Actions her push ve pull request'te Node 22 ile `npm ci`, lint,
format denetimi ve testleri çalıştırır.

## PM2 ile Yayınlama

```bash
npm install -g pm2
pm2 start ecosystem.config.cjs --env production
pm2 logs moderasyon-bot
```

## Lisans

ISC
