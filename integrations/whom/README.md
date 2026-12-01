# Whom DOC9 — homologação isolada

Este protótipo não está conectado à interface do Infinitum, não consulta processos, não peticiona e não altera o Supabase. Seu objetivo é testar a integração oficial de forma controlada antes de qualquer integração ao CRM.

Referências:
- https://cloud-dev.doc9.com.br/docs
- https://pypi.org/project/whom-integration/
- https://cloudchat2.cloudhumans.com/hc/base-de-conhecimento/articles/1754489702-concessao-ao-whom-integracao

A documentação Swagger não pôde ser extraída no ambiente de implementação. A instalação real do SDK também não pôde ser concluída; a interface de PJe deverá ser confirmada no pacote instalado. Os sete testes unitários usam objetos simulados e não comprovam autenticação externa.

## Pré-requisitos

- Ambiente Python isolado e navegador/driver compatível com o SDK.
- Concessão de integração expressamente autorizada para o sistema e certificado desejados.
- Identificador de integração e token emitidos pelo provedor; não use ID de extensão da Chrome Web Store como substituto sem confirmação.
- Variáveis de ambiente injetadas por um gerenciador de segredos: WHOM_ENVIRONMENT (development ou production), WHOM_INTEGRATION_TOKEN, WHOM_EXTENSION_ID.
- Não reutilize credenciais entre homologação e produção; confirme o host e o escopo com a DOC9 antes de testar.

## Testes

No diretório integrations/whom:

```sh
python -m unittest -v test_probe
python -m pip install -r requirements.txt
python probe.py
```

O comando sem argumentos apenas verifica configuração e carregamento do SDK. Somente após a autorização e a confirmação do ambiente, execute explicitamente:

```sh
python probe.py --authenticate
```

O retorno sdk_authentication_returned significa somente que a chamada terminou sem falha explícita. tribunal_verified permanece falso; é necessária verificação independente do acesso autorizado. Não há execução automática de workflow.

## Próxima etapa

Depois de validar o SDK real, sua licença, as concessões e o acesso em homologação, implementar um serviço isolado de consulta somente leitura, com controle por usuário/empresa, auditoria e revogação. Não exponha tokens, dados de sessão ou certificados à aplicação web. Não disponibilize esta prova de conceito como fonte judicial operacional.
