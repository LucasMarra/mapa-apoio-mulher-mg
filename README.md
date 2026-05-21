# Mapa Seguro MG

Protótipo estático para o projeto UPX6: mapa e lista de pontos de apoio a
mulheres em situação de violência em Minas Gerais.

## Como rodar

Abra a pasta no terminal e rode um servidor estático:

```bash
python3 -m http.server 5173
```

Depois acesse:

```text
http://localhost:5173
```

## Escopo do protótipo

- Busca por cidade, bairro, serviço ou nome da unidade.
- Filtros por tipo: delegacia, acolhimento, psicossocial e digital.
- Mapa com Leaflet e OpenStreetMap.
- Botões rápidos para 190, 180 e Delegacia Virtual MG.
- Cards com telefone, horário, endereço, rota e fonte oficial.
- Base ampliada com diretório complementar do SINJUS-MG/SIMPI.

Alguns pontos complementares usam marcador aproximado por cidade quando a fonte
lista endereço e telefone, mas não fornece coordenada oficial de porta.

## Fontes usadas

- Portal MG: unidades da Polícia Civil e Delegacia Virtual.
- Prefeitura de Belo Horizonte: Saúde da Mulher e equipamentos municipais.
- Prefeitura de Uberlândia: Proteção à Mulher e à Diversidade.
- Prefeitura de Varginha: CIAM Varginha.
- Prefeitura de Alfenas: pontos de acolhimento para mulheres.
- Agência Minas: inauguração da DEAM Bom Despacho.
- SINJUS-MG / SIMPI: diretório complementar de DEAMs e rede de atendimento.
- Gov.br: Ligue 180.

Os dados devem ser revisados antes de apresentação pública ou deploy, porque
horários, telefones e endereços de serviços públicos podem mudar.
