# Perfil jurídico rastreável — primeira etapa

O classificador compartilhado em `supabase/functions/_shared/judicial-profile.mjs` utiliza somente trechos textuais de DJEN/DataJud com data identificada. Classificações são indícios, não conclusões jurídicas definitivas. A ausência de evento não significa negativa de gratuidade, pagamento ou perda de direito. A concessão pode referir-se a parte diferente; confira o inteiro teor.

- Scanner manual e Hermes agendado salvam `review.judicialProfiles` por CNJ no JSON de `office_scan_runs`; não há nova tabela ou alteração de política de acesso.
- A consulta judicial e o dossiê usam os registros retornados ou armazenados e exibem a evidência por campo.
- A carteira compartilhada mostra indícios dos últimos resumos DataJud/DJEN, e oferece acesso ao histórico. Não equivale a uma auditoria completa de todo o acervo.
- O SuperAgent não mistura classificações de CNJs diferentes. Não há ações automáticas sobre prazos, cadastros, pagamentos ou comunicações.

## Validação e implantação

`node --test tests/judicial-profile.test.mjs tests/judicial-profile-integration.test.mjs`, `npm test`, `npm run typecheck`, `npm run test:dom`, `npm run build`.

Para o Hermes de servidor, publicar a Edge Function blackhole-hermes-scan com a dependência compartilhada depois de aprovar a CI. Para a carteira completa: reprocessar históricos autorizados em lotes com controle de taxa e política de retenção, e agregar indicadores sem tratar registros não analisados como zero. Não há backfill nem nova consulta massiva nesta etapa. A extração de PDF integral, confirmação manual persistente, indicadores agregados e auditoria pré-protocolo exigem integrações adicionais.
