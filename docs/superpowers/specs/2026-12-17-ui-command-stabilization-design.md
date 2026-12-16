# Moderasyon — UI ve Etkileşim Stabilizasyonu Tasarımı

**Tarih:** 2026-12-17

## Amaç

Moderasyon botunun tüm embed çıktılarını ortak marka kimliğine kavuşturmak ve etkileşim/router/pager sınır durumlarını güvenilir hale getirmek.

## Kapsam

- `src/utils/embedBuilder.js`: `BRAND = 'Moderasyon'` marka footer'ı, genişletilmiş `EmbedColor` paleti, `truncate()` / `field()` güvenli alan yardımcıları; mevcut `createEmbed/success/error/warn/info` imzaları korunur (tüm komut, event, log ve manager embed'leri otomatik marka footer'ı alır).
- `src/utils/respond.js`: `deferEphemeral(interaction)` ve `respond(interaction, payload)` — reply → editReply → followUp akışı.
- `src/events/interaction/interactionCreate.js`: bilinmeyen komut ve tanınmayan buton/menü/modal `customId`'si ephemeral hata embed'iyle yanıtlanır; handler hataları kullanıcıya embed ile döner; deferred hata `editReply` kullanır.
- `src/components/pager.js`: bilinmeyen `kind` için uyarı embed'i; footer marka ekli; sebep alanları `truncate` ile güvenli; sayfa/ban listesi davranışı korunur.
- `src/utils/moderation.js`: ceza embed'lerinde `field()`/`truncate` güvenliği, marka footer'ı; ceza akışı ve eskalasyon davranışı değişmez.
- `/help` ve `/ping`: marka footer'lı, güvenli alanlı embed görünümü.
- Testler: embed fabrikası, respond/router uç durumları, pager bilinmeyen tür + marka footer'ı, moderation embed alan sınırları.
- Dokümantasyon ve sürüm: README, `package.json` `2.2.0`, `v2.2.0` tag + GitHub push, Obsidian vault senkronu.

## Kapsam dışı

Yeni moderasyon komutu/otomasyon kuralı eklemek, ceza akışı sırasını veya eskalasyon eşiklerini değiştirmek, veritabanı şemasına dokunmak.
