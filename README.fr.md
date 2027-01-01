[English](README.md) · [Svenska](README.sv.md) · [Deutsch](README.de.md) · **Français** · [Español](README.es.md) · [Italiano](README.it.md)

# Carnet de recettes

**Photographiez une recette, et votre IA en fait la vôtre.** Une demi-minute plus tard, elle est dans votre propre carnet, avec les produits, les étapes et chaque calorie calculée.

![Une fiche de recette manuscrite est photographiée et devient une recette complète avec image, calories et étapes](docs/bilder/fr/foto-till-recept.webp)

*Le vrai programme et une vraie réponse. L’attente est coupée.*

Une fiche de la main de votre grand-mère, une page de livre de cuisine, un lien ou un texte : tout convient. L’IA lit la recette, et le programme calcule, gramme par gramme, avec les chiffres des tables alimentaires et des emballages.

## Demandez ensuite ce que vous préférez

« Plus léger. Et on a du riz, pas de pommes de terre. » Vous voyez seulement ce qui changerait, et rien n’est enregistré sans votre accord. Une autre viande ou la mijoteuse sont à un clic.

![La proposition : les calories avant et après, et les produits qui changent, les anciens barrés](docs/bilder/fr/forslag.webp)

## Le dîner pour toute la semaine

Placez les recettes sur les jours. La liste de courses fait ses comptes toute seule : les oignons de trois plats sur une seule ligne, et des paquets plutôt que des grammes.

![La semaine, avec un plat et ses calories pour chaque soir](docs/bilder/fr/vecka.webp)

## Et tout vous suit sur le téléphone

Cuisinez une étape à la fois, en grandes lettres et avec des minuteurs. Cochez ce que vous avez à la maison, puis le reste au magasin, rayon par rayon. L’IA est aussi dans le téléphone.

![L’application pour téléphone : la semaine, une étape avec minuteur et la liste de courses](docs/bilder/fr/telefon.webp)

## Votre IA le construit pour vous

Aucune inscription. Vous récupérez ce projet, et **votre propre IA construit le programme et l’application pour téléphone**, en s’y connectant elle-même. Aucune IA n’est choisie d’avance : vous prenez le service que vous voulez. Tout reste sur votre ordinateur et votre téléphone : pas de compte, pas de cloud.

Le programme existe en français, anglais, suédois, allemand, espagnol et italien, et les produits, le magasin et les mesures suivent. Dans Windows et sur le téléphone, il porte son nom suédois, *Receptbanken*.

## Pour commencer

Il vous faut un ordinateur sous Windows. Votre IA fait le plus gros du travail, et vous dites oui ou non en chemin.

1. **Procurez-vous un outil capable de construire des programmes.** Claude Code, Codex et Grok Build en sont trois exemples. Demandez à votre service s’il est compris dans votre abonnement.
2. **Collez ceci dans l’outil :**

   > Récupère github.com/Badwolfpup/receptbanken, lis AGENTS.md et connecte-toi comme IA dans Carnet de recettes. Explique-moi chaque étape, et demande-moi avant que quoi que ce soit ne coûte de l’argent.

   Elle vous aide à choisir un modèle, puis construit le programme et l’application pour téléphone.
3. **Créez une clé** sur le site du service. Avec elle, Carnet de recettes peut interroger l’IA de lui-même. Demandez à votre service d’IA comment fonctionne le paiement quand on utilise une clé, et si une partie est comprise dans votre abonnement.
4. **Collez la clé dans Carnet de recettes**, une fois sur l’ordinateur et une fois sur le téléphone. Jamais dans la conversation avec l’IA.

Bon à savoir avant de commencer :

- **La clé est comme une carte bancaire.** Ne l’envoyez à personne et ne l’enregistrez pas parmi les fichiers du projet. Si elle tombe entre de mauvaises mains, supprimez-la chez le service et créez-en une nouvelle.
- **Vous payez chaque question.** Lors de nos essais avec Claude Sonnet, une recette coûtait environ 5 à 20 cents américains. Nous n’avons essayé que Claude. Votre IA cherche ce qui convient chez votre service.
- **Fixez deux plafonds**, l’un dans Carnet de recettes et l’autre chez le service, et **désactivez la recharge automatique**.
- **Une IA peut se tromper.** Relisez la recette avant de la préparer.

## Version toute prête sans IA

Vous voulez seulement voir à quoi cela ressemble, ou vous passer d’IA ? Le voici, tout prêt :

- [Télécharger pour Windows](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken-win-Setup.exe)
- [Télécharger pour Android](https://github.com/Badwolfpup/receptbanken/releases/latest/download/Receptbanken.apk)

Vous y faites tout à la main :
récupérer des recettes sur des sites ou écrire les vôtres, chercher des produits dans la table nutritionnelle et au magasin, planifier la semaine et obtenir une liste de courses.

Le programme n’est pas signé, et Windows peut vous avertir la première fois : choisissez « Informations complémentaires », puis « Exécuter quand même ».

Si vous passez plus tard à la version avec IA, le programme sur l’ordinateur garde ce que vous y avez mis. L’application du téléphone, elle, doit être supprimée et remplacée par celle que construit votre IA : synchronisez-la d’abord avec l’ordinateur.

## D’où viennent les chiffres

| Source | Pour quoi | Clé |
|---|---|---|
| [Table Ciqual 2025](https://ciqual.anses.fr), Anses | Aliments bruts et produits courants | Aucune, fournie avec le programme |
| Boutique en ligne d’Auchan | L’étiquette des produits emballés | Aucune (non officiel, utilisé avec modération) |
| [Open Food Facts](https://world.openfoodfacts.org) | L’étiquette, quand le magasin ne répond pas | Aucune |
| [CoFID](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) et [USDA FoodData Central](https://fdc.nal.usda.gov) | Les épices et ce qui manque ailleurs | USDA : facultative, gratuite |
| [Wikimedia Commons](https://commons.wikimedia.org) et [Pexels](https://www.pexels.com/api/) | Les images des recettes | Pexels : facultative, gratuite |

Les calories sont une estimation et non un avis médical.

## Ce qui quitte votre ordinateur

Les recettes, votre poids et la semaine sont des fichiers dans `Documents\Receptbanken`. Le téléphone et l’ordinateur se synchronisent, chiffrés, sur votre propre réseau. Ce qui part vers l’extérieur, ce sont
les recherches auprès des sources ci-dessus et, avec une IA, la recette sur laquelle vous l’interrogez et les noms de vos produits.

## Licence

[MIT](LICENSE) : libre d’utilisation, de modification et de partage, tant que le texte de la licence l’accompagne. Les tables nutritionnelles fournies avec le projet ont [leurs propres licences](server/livsmedel/LICENSE.md).
