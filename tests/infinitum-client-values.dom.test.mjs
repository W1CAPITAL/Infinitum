import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
const {transformSync}=require('next/dist/build/swc');
require.extensions['.jsx']=(mod,filename)=>{
 const {code}=transformSync(readFileSync(filename,'utf8'),{filename,jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}},target:'es2022'},module:{type:'commonjs'}});
 mod._compile(code,filename);
};
const Profile=require('../components/infinitum-client-profile.jsx').default;
const fixture={id:'h:test',historical_id:'test',cliente:'Cliente de teste',banco:null,processos:[],processos_count:0,vendas_count:2,negocios:[],receber:[],vendas:[{produto:'LAUDO',valor_bruto_informado:'3499.20',valor_liquido_informado:'3079.29',forma_pagamento_informada:'CARTAO 2X',consultor:'Consultor',data_origem:'2025-07-16'},{produto:'CERTIDAO',valor_historico_informado:'750',data_origem:'2024-01-01'}]};
const render=client=>renderToStaticMarkup(React.createElement(Profile,{client,company:'test',db:{},onClose(){}})).replace(/\u00a0/g,' ');
test('the default client overview shows sale amounts and payment method without opening another tab',()=>{
 const html=render(fixture);
 assert.match(html,/3\.499,20/);assert.match(html,/3\.079,29/);assert.match(html,/750,00/);assert.match(html,/CARTAO 2X/);
 assert.match(html,/Valor bruto/);assert.match(html,/Valor líquido/);assert.match(html,/Valor histórico/);
});
test('a client without sale records is not displayed as having zero in recorded revenue',()=>{
 const html=render({...fixture,vendas:[],vendas_count:0});
 assert.match(html,/Nenhuma venda histórica associada/);
 assert.doesNotMatch(html,/R\$\s*0,00/);
});
