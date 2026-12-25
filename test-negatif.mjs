// Test negatif : un manifeste volontairement incorrect doit etre rejete.
import { Deployment } from 'kubernetes-models/apps/v1/Deployment';

const incorrect = {
  metadata: { name: 'catalogue' },
  spec: {
    replicas: 'trois',                 // doit etre un entier
    selector: { matchLabels: { app: 'catalogue' } },
    template: {
      metadata: { labels: { app: 'catalogue' } },
      spec: { containers: [] },        // liste vide interdite
    },
  },
};

try {
  new Deployment(incorrect).validate();
  console.log('ECHEC DU TEST : le manifeste incorrect a ete accepte');
  process.exit(1);
} catch (e) {
  console.log('OK : le manifeste incorrect est rejete ->', String(e.message).slice(0, 160));
}