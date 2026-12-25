# TP 33 — Déploiement d'une application Spring Boot sur Kubernetes

**Cours :** Architecture Microservices — orchestration et exploitation

**Objectif :** décrire le déploiement d'un microservice Spring Boot sur **Kubernetes** :
`Deployment` (rolling update), `Service`, sondes de santé, `ConfigMap`, **HPA**,
`PodDisruptionBudget` et `Ingress`, puis **valider les manifestes**.

> Le lab (280) est protégé par connexion ; ce TP s'appuie sur son titre officiel :
> **« TP 33 : Déploiement d'une application Spring Boot sur Kubernetes »**.

---

## Capture d'exécution

![Validation des manifestes](screenshots/tp33-manifestes.png)

Les 7 ressources sont **conformes aux schémas officiels Kubernetes**, le validateur
**rejette** un manifeste incorrect (test négatif), et `kubectl kustomize` produit l'ensemble.

---

## 1. Contenu du déploiement (`k8s/`)

```
k8s/
├── kustomization.yaml        # point d'entree unique
└── base/
    ├── namespace.yaml        # tp33
    ├── configmap.yaml        # variables d'environnement
    ├── deployment.yaml       # 3 replicas, rolling update, 3 sondes, securite
    ├── service.yaml          # ClusterIP :80 -> containerPort 8080
    ├── hpa.yaml              # 3 -> 6 pods a 60 % CPU
    ├── pdb.yaml              # au moins 2 pods pendant un drain
    └── ingress.yaml          # exposition HTTP
```

Déploiement :

```powershell
kubectl apply -k k8s/
kubectl -n tp33 get pods,svc,hpa,pdb
kubectl -n tp33 rollout status deployment/catalogue
```

## 2. Les décisions qui comptent

### Rolling update sans coupure

```yaml
strategy:
  type: RollingUpdate
  rollingUpdate:
    maxSurge: 1          # un pod de plus pendant la mise a jour
    maxUnavailable: 0    # jamais moins de 3 pods disponibles
```

`maxUnavailable: 0` est le réglage clé : Kubernetes remplace les pods **un par un**, sans
passer sous le nombre désiré.

### Trois sondes, trois rôles

| Sonde | Endpoint | Rôle |
|---|---|---|
| **startup** | `/actuator/health/liveness` | laisse la JVM démarrer (30 × 5 s) |
| **readiness** | `/actuator/health/readiness` | trafic **seulement** si l'app est prête |
| **liveness** | `/actuator/health/liveness` | redémarre un pod bloqué |

Le TP montre pourquoi il en faut **trois** : une JVM met souvent 20-30 s à démarrer ; sans
`startupProbe`, une `livenessProbe` trop courte tue les pods en boucle (`CrashLoopBackOff`).

### Ressources et autoscaling

```yaml
resources:
  requests: { cpu: 100m, memory: 256Mi }
  limits:   { cpu: 500m, memory: 512Mi }
```

* `requests` sert au **scheduler** (placement) et à l'HPA (pourcentage CPU) ;
* `limits` évite qu'un pod affamé les voisins (throttling CPU, OOMKill mémoire).
* Sans `requests`, l'HPA ne peut pas calculer d'utilisation en pourcentage.

### Sécurité du conteneur

```yaml
securityContext:
  runAsNonRoot: true
  readOnlyRootFilesystem: true
  allowPrivilegeEscalation: false
  capabilities: { drop: ["ALL"] }
```

`readOnlyRootFilesystem` impose de monter un `emptyDir` sur `/tmp` : c'est un piège
fréquent (Spring Boot écrit dans `/tmp` au démarrage).

## 3. Vérifications (sans cluster)

Le cluster n'était pas disponible sur ce poste (aucun contexte, RAM insuffisante),
la validation a donc été faite **hors-ligne contre les schémas Kubernetes officiels** :

```
  OK   configmap.yaml     v1/ConfigMap
  OK   deployment.yaml    apps/v1/Deployment
  OK   hpa.yaml           autoscaling/v2/HorizontalPodAutoscaler
  OK   ingress.yaml       networking.k8s.io/v1/Ingress
  OK   namespace.yaml     v1/Namespace
  OK   pdb.yaml           policy/v1/PodDisruptionBudget
  OK   service.yaml       v1/Service

7 manifeste(s) conformes au schema Kubernetes, 0 en erreur
```

Et un **test négatif** prouve que la validation n'est pas complaisante :

```
OK : le manifeste incorrect est rejete -> data/spec/replicas must be integer
```

Enfin `kubectl kustomize k8s/` rend bien les 7 ressources (Namespace, ConfigMap,
Service, Deployment, PodDisruptionBudget, HorizontalPodAutoscaler, Ingress).

### Lancer la validation

```powershell
npm install
node valider.mjs         # 7/7 conformes
node test-negatif.mjs    # rejette un manifeste incorrect
kubectl kustomize k8s/   # rendu final
```

## 4. Ce qu'il faudrait pour un vrai déploiement

| Étape | Commande / outil |
|---|---|
| Build de l'image | `docker build -t tp33/catalogue:1.0.0 ./app` |
| Chargement dans le cluster | `kind load docker-image` / `minikube image load` / registry |
| Déploiement | `kubectl apply -k k8s/` |
| Suivi | `kubectl -n tp33 get pods -w` |
| Logs | `kubectl -n tp33 logs -l app=catalogue --tail=50` |
| Rollback | `kubectl -n tp33 rollout undo deployment/catalogue` |

## 5. Pièges

| Piège | Symptôme | Correctif |
|---|---|---|
| pas de `startupProbe` | `CrashLoopBackOff` au démarrage JVM | `failureThreshold` suffisant |
| `readOnlyRootFilesystem` sans volume `/tmp` | `Read-only file system` | `emptyDir` monté sur `/tmp` |
| `imagePullPolicy: Always` + image locale | `ImagePullBackOff` | `IfNotPresent` avec image chargée |
| `requests` absents | HPA inopérant, pods mal placés | déclarer `requests` |
| `limits.memory` trop bas | pod tué (`OOMKilled`) | dimensionner (> 512Mi pour une JVM Spring) |
| PDB sans plusieurs réplicas | drain bloqué | `minAvailable` < replicas |