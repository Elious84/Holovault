// Sonde de déploiement en lecture seule. Ne journalise aucune annonce.
const base='https://holovault-fr.netlify.app';
for(const route of ['health','quality','deals','status']){
 const r=await fetch(base+'/api/'+route,{signal:AbortSignal.timeout(60000)});
 if(!r.ok)throw Error(route+' HTTP '+r.status);
 const body=await r.json() as {ok:boolean;version:string;demo:boolean;ebay:{configured:boolean};cadence:{late:boolean};cards:number;items:unknown[]};
 if(route==='health'&&(!body.ok||(process.env.EXPECT_REVISION&&!process.env.EXPECT_REVISION.startsWith(body.version))))throw Error('Révision inattendue');
 if(route==='status'&&(body.demo||!body.ebay?.configured||body.cadence?.late))throw Error('Collecte indisponible ou retardée');
 if(route==='quality'&&!Number.isInteger(body.cards))throw Error('Qualité absente');
 if(route==='deals'&&!Array.isArray(body.items))throw Error('Format des offres invalide');
 console.log(route,'OK');
}
export {};
