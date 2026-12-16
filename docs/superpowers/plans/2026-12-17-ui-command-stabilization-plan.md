# Moderasyon — UI ve Etkileşim Stabilizasyonu Uygulama Planı

**Spec:** `docs/superpowers/specs/2026-12-17-ui-command-stabilization-design.md`

## Görevler

1. **Embed fabrikası (TDD):** `tests/embedBuilder.test.js` marka footer'ı (`footer • Moderasyon`), güvenli alan kısaltması ve varyantları doğrular; `src/utils/embedBuilder.js` uygulanır.
2. **Yanıt yardımcısı + router:** `tests/stabilization.test.js` respond akışı, bilinmeyen komut/buton yanıtı, deferred hata `editReply`, handler hata embed'ini doğrular; `src/utils/respond.js` eklenir, `src/events/interaction/interactionCreate.js` güncellenir.
3. **Pager + moderasyon görünümleri:** `pager` bilinmeyen tür uyarısı, marka footer'ı ve güvenli alanlar; `moderation.js` ceza embed'lerinde `field()`/`truncate`; `/help` ve `/ping` marka footer'ı; testler eklenir.
4. **Dokümantasyon, sürüm, yayın:** README + `package.json` `2.2.0`; `npm test`, `npm run lint`, `npm run format:check`; commit, `v2.2.0` tag, push; vault notları güncellenir.
