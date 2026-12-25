# TP 33 — Déploiement d'une application Spring Boot sur Kubernetes

Manifestes Kubernetes complets pour un microservice Spring Boot : `Deployment` en
rolling update, `Service`, **trois sondes**, `ConfigMap`, `HPA`, `PodDisruptionBudget`,
`Ingress` — **validés contre les schémas officiels**.

📄 **Rapport : [docs/RAPPORT-TP33.md](docs/RAPPORT-TP33.md)**

## Aperçu

![Validation](docs/screenshots/tp33-manifestes.png)

## Déployer

```powershell
kubectl apply -k k8s/
kubectl -n tp33 get pods,svc,hpa,pdb
kubectl -n tp33 rollout status deployment/catalogue
```

## Valider hors-ligne (sans cluster)

```powershell
npm install
node valider.mjs         # 7/7 conformes aux schémas Kubernetes
node test-negatif.mjs    # prouve que le validateur rejette un manifeste invalide
kubectl kustomize k8s/   # rendu final
```

## Contenu

| Fichier | Ressource |
|---|---|
| `k8s/kustomization.yaml` | point d'entrée |
| `base/deployment.yaml` | 3 replicas, `maxUnavailable: 0`, sondes startup/readiness/liveness, conteneur non-root en racine en lecture seule |
| `base/service.yaml` | ClusterIP 80 → 8080 |
| `base/hpa.yaml` | 3 → 6 pods à 60 % CPU |
| `base/pdb.yaml` | au moins 2 pods pendant un drain |
| `base/ingress.yaml` | exposition HTTP |
| `base/configmap.yaml` | variables d'environnement |
| `base/namespace.yaml` | `tp33` |

## Points clés

- `maxUnavailable: 0` : rolling update **sans coupure**
- **trois sondes** : sans `startupProbe`, la `livenessProbe` tue une JVM lente (`CrashLoopBackOff`)
- `requests` obligatoires pour l'HPA ; `limits` pour éviter l'OOMKill
- `readOnlyRootFilesystem` impose un `emptyDir` sur `/tmp`
- validation par schémas officiels + test négatif (pas seulement « ça parse »)

## Validation

```
7 manifeste(s) conformes au schema Kubernetes, 0 en erreur
test negatif : manifeste incorrect rejete (replicas must be integer)
```