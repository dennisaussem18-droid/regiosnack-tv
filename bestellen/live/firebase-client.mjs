import {firebaseConfig} from './config.mjs';
export async function connect(role){
  if(!firebaseConfig || firebaseConfig.projectId!=='regiosnack-bestellsystem' || !firebaseConfig.databaseURL) throw Error('Bestellsystem nicht verbunden.');
  const [core,auth,db] = await Promise.all(['app','auth','database'].map(m=>import('https://www.gstatic.com/firebasejs/11.10.0/firebase-'+m+'.js')));
  const app=core.initializeApp(firebaseConfig, role === 'staff' ? 'regiosnack-staff' : 'regiosnack-customer');
  return {auth,db,account:auth.getAuth(app),database:db.getDatabase(app)};
}
