# Focus — un bilan du soir sur un seul écran — design court

> Date : 2026-12-09 · Besoin : Evan · Rédaction : Claude
> Remplace les §5.3 et §5.4 de la [spec phase 5](2026-12-07-phase-5-bilan-design.md). Le reste de cette spec (quel jour le bilan montre, haut du bilan, notification, données) ne change pas. Validé par Evan le 2026-12-09 (« Oui, vas-y »).

## Pourquoi

Après une semaine d'usage, Evan trouve le bilan trop lourd. Le soir, il veut que l'app sache ce qu'il a fait, puis préparer demain « simplement et efficacement ». Aujourd'hui, il faut trois étapes : décider chaque tâche non faite (on ne peut pas valider avant), passer sur un écran « Planifier demain » à cinq parties, puis appuyer sur « C'est prêt ».

Autre problème signalé : une tâche ajoutée pour demain (ou replanifiée à une autre date) n'apparaît **nulle part** avant son jour. Il ne la voit plus et ne sait pas si elle a été enregistrée.

## Ce qui change

**1. Le bilan tient sur un seul écran, avec un seul bouton.**

- En haut, sans changement : la barre du jour, la ligne Priorités · Focus · Habitudes, le coach.
- **Fait aujourd'hui (n)** (« Fait hier » pour un bilan en retard) : la liste des tâches finies ce jour-là. Section repliée.
- **Demain · mercredi 10 décembre** (« Aujourd'hui · … » quand le bilan d'hier se fait le matin) :
  - les tâches non finies (du jour du bilan et des jours d'avant, hors tâches récurrentes) apparaissent dans la liste avec la mention « pas finie », ou « pas finie · samedi 5 décembre » si elles sont plus anciennes. Un ✕ les abandonne, et toucher leur titre ouvre « Replanifier » (demain, autre jour, À trier) ;
  - les tâches déjà prévues ce jour-là ;
  - l'étoile sur chaque ligne, pour les priorités ;
  - l'ajout rapide ;
  - « Depuis À trier », « Échéances » et « Habitudes », repliées.
- **C'est prêt** : les tâches non finies qui restent partent au jour suivant (comptées une fois comme reportées), le bilan est enregistré avec son résumé, et la journée suivante est notée comme préparée. Ensuite l'écran affiche « Demain est prêt. » comme avant.
- Mettre l'étoile sur une tâche non finie l'envoie au jour suivant tout de suite, comme priorité de ce jour.

**2. On voit ce qui est prévu après aujourd'hui.**

- En bas de l'écran Aujourd'hui, deux sections repliées : **Demain (n)** et **Plus tard (n)**. Ces tâches portent une date après aujourd'hui et ne sont pas abandonnées. Dans « Plus tard », chaque tâche montre son jour.
- Dans la feuille « Nouvelle tâche », un message confirme où va la tâche quand elle ne va pas aujourd'hui : « Ajoutée pour demain. » ou « Ajoutée dans la Boîte. ».

## Approches envisagées

- **A. Un seul écran, les tâches non finies passent à demain par défaut** (choisie par Evan). Le moins d'actions : un soir sans rien à changer = un bouton. Les tâches restent visibles, marquées « pas finie », donc rien ne glisse en silence (anti-objectif §2 respecté).
- B. Garder la décision obligatoire pour chaque tâche, mais sur le même écran : moins de clics qu'avant, mais reste la corvée qu'Evan veut éviter.
- C. Report automatique sans rien montrer : le plus rapide, mais les tâches glissent en silence, ce que la spec interdit.

## Laissé au constructeur [choix Claude]

- Un bilan déjà validé sur un autre appareil sans que demain soit préparé (ancienne version) ouvre le même écran ; « C'est prêt » n'y réécrit pas le résumé.
- La bannière d'Aujourd'hui « Bilan d'hier à terminer » garde son texte.
- « À venir » (échéances) ne change pas, même si une tâche peut aussi apparaître dans « Demain ».
