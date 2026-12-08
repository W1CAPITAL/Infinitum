export const CONFLICT_LEVELS=Object.freeze([
 {min:0,max:20,label:'Baixo',emoji:'🟢',tone:'low',preset:10,color:'238653',tooltip:'0% a 20% · Baixo: diálogo geralmente cooperativo, com divergências pontuais e sem escalonamento relevante.'},
 {min:21,max:40,label:'Atenção',emoji:'🟡',tone:'attention',preset:30,color:'B58A18',tooltip:'21% a 40% · Atenção: divergências pontuais ou necessidade de alinhamentos adicionais.'},
 {min:41,max:60,label:'Moderado',emoji:'🟠',tone:'moderate',preset:50,color:'D97732',tooltip:'41% a 60% · Moderado: desacordos recorrentes que exigem acompanhamento e registro.'},
 {min:61,max:80,label:'Alto',emoji:'🔴',tone:'high',preset:70,color:'C23B45',tooltip:'61% a 80% · Alto: escalonamentos frequentes ou tratativas difíceis de concluir.'},
 {min:81,max:100,label:'Crítico',emoji:'🚨',tone:'critical',preset:90,color:'8F1D35',tooltip:'81% a 100% · Crítico: impasses intensos ou risco operacional que exige protocolo de gestão.'}
]);

export function validateConflictScore(value){
 if(value==null)return null;
 const score=typeof value==='number'?value:Number(value);
 if(!Number.isInteger(score)||score<0||score>100)throw new Error('A classificação deve ser um número inteiro entre 0 e 100.');
 return score;
}

export function conflictLevel(value){
 let score;
 try{score=validateConflictScore(value)}catch{return null}
 if(score==null)return null;
 return CONFLICT_LEVELS.find(level=>score>=level.min&&score<=level.max)||null;
}
