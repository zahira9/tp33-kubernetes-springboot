// Validation hors-ligne des manifestes contre les schemas Kubernetes officiels.
// Chaque modele de kubernetes-models embarque une methode validate() generee
// depuis la specification OpenAPI de Kubernetes : aucun cluster n'est requis.
import fs from 'node:fs';
import path from 'node:path';
import { load } from 'js-yaml';

const modeles = {
  'v1/Namespace': () => import('kubernetes-models/v1/Namespace'),
  'v1/ConfigMap': () => import('kubernetes-models/v1/ConfigMap'),
  'v1/Service': () => import('kubernetes-models/v1/Service'),
  'apps/v1/Deployment': () => import('kubernetes-models/apps/v1/Deployment'),
  'autoscaling/v2/HorizontalPodAutoscaler': () => import('kubernetes-models/autoscaling/v2/HorizontalPodAutoscaler'),
  'policy/v1/PodDisruptionBudget': () => import('kubernetes-models/policy/v1/PodDisruptionBudget'),
  'networking.k8s.io/v1/Ingress': () => import('kubernetes-models/networking.k8s.io/v1/Ingress'),
};

const dossier = 'k8s/base';
let ok = 0;
let ko = 0;

for (const fichier of fs.readdirSync(dossier).filter((f) => f.endsWith('.yaml')).sort()) {
  const doc = load(fs.readFileSync(path.join(dossier, fichier), 'utf8'));
  const cle = `${doc.apiVersion}/${doc.kind}`;
  const chargeur = modeles[cle];
  if (!chargeur) {
    console.log(`  SKIP ${fichier.padEnd(18)} type non couvert : ${cle}`);
    continue;
  }
  const mod = await chargeur();
  const Classe = mod[doc.kind];
  try {
    new Classe(doc).validate();
    console.log(`  OK   ${fichier.padEnd(18)} ${cle}`);
    ok++;
  } catch (e) {
    console.log(`  KO   ${fichier.padEnd(18)} ${String(e.message).slice(0, 200)}`);
    ko++;
  }
}
console.log(`\n${ok} manifeste(s) conformes au schema Kubernetes, ${ko} en erreur`);
process.exit(ko === 0 ? 0 : 1);