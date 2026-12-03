/* =========================================================
   LGMA — Données : prix, options, types d'entreprise
   Modifie les prix ici, tout le site se met à jour.
   ========================================================= */

const BASE_PRICE = 50; // € / mois

// Ce qui est inclus dans le prix de base
const INCLUDED = [
  "Design sur mesure à vos couleurs",
  "Site adapté mobile, tablette & ordinateur",
  "Jusqu'à 5 pages (accueil, services, à propos, contact…)",
  "Formulaire de contact",
  "Carte Google Maps & horaires",
  "Liens vers vos réseaux sociaux",
  "Petites modifications de texte & photos",
];

// Options disponibles pour TOUS les types d'entreprise
const COMMON_OPTIONS = [
  { id: "hebergement", name: "Hébergement mensuel", desc: "Serveur rapide et sécurisé, certificat SSL (cadenas https), sauvegardes", price: 10, tag: "Recommandé" },
  { id: "domaine", name: "Nom de domaine personnalisé", desc: "votre-entreprise.fr ou .com, renouvellement géré par nous", price: 3, tag: "Recommandé" },
  { id: "email", name: "Adresse e-mail pro", desc: "contact@votre-entreprise.fr (jusqu'à 3 boîtes)", price: 4 },
  { id: "maintenance", name: "Maintenance & mises à jour", desc: "Mises à jour, sécurité, modifications illimitées sur demande", price: 8 },
  { id: "seo", name: "Référencement Google (SEO)", desc: "Optimisation pour apparaître dans les recherches locales", price: 15 },
  { id: "fiche_google", name: "Fiche Google Business", desc: "Création et suivi de votre fiche Google Maps", price: 5 },
  { id: "avis", name: "Avis Google sur le site", desc: "Affichage automatique de vos meilleurs avis clients", price: 3 },
  { id: "multilingue", name: "Site multilingue", desc: "Version anglaise (ou autre langue) de votre site", price: 7 },
  { id: "blog", name: "Blog / actualités", desc: "Publiez vos news et promos vous-même", price: 5 },
  { id: "pages_sup", name: "Pages supplémentaires", desc: "Jusqu'à 10 pages au lieu de 5", price: 5 },
  { id: "whatsapp", name: "Bouton WhatsApp / appel", desc: "Bouton flottant pour vous contacter en 1 clic", price: 2 },
  { id: "newsletter", name: "Newsletter & e-mailing", desc: "Collecte d'e-mails et envoi de campagnes", price: 6 },
  { id: "stats", name: "Statistiques de visite", desc: "Tableau de bord des visiteurs chaque mois", price: 4 },
  { id: "chatbot", name: "Chatbot IA 24h/24", desc: "Répond automatiquement aux questions fréquentes", price: 12 },
  { id: "logo", name: "Création / refonte de logo", desc: "Logo pro + déclinaisons réseaux sociaux", price: 5 },
  { id: "rgpd", name: "Pack RGPD & mentions légales", desc: "Bandeau cookies, mentions légales, politique de confidentialité", price: 2 },
];

// Options logiques selon le secteur
const CATEGORIES = {
  beaute: {
    label: "Beauté & bien-être", icon: "💇",
    options: [
      { id: "rdv_admin", name: "Prise de rendez-vous + panel admin", desc: "Vos clients réservent en ligne, vous gérez l'agenda depuis votre espace", price: 15, tag: "Populaire" },
      { id: "rappel_sms", name: "Rappels SMS automatiques", desc: "Moins de rendez-vous oubliés", price: 6 },
      { id: "acompte", name: "Acompte en ligne", desc: "Paiement d'un acompte à la réservation", price: 8 },
      { id: "multi_employes", name: "Agenda multi-employés", desc: "Chaque collaborateur a son planning", price: 7 },
      { id: "carte_prestations", name: "Carte des prestations & tarifs", desc: "Menu de vos services clair et à jour", price: 3 },
      { id: "portfolio", name: "Galerie de réalisations", desc: "Avant / après, photos de vos créations", price: 4 },
      { id: "fidelite", name: "Carte de fidélité digitale", desc: "Points et récompenses pour vos habitués", price: 5 },
      { id: "cartes_cadeaux", name: "Cartes cadeaux en ligne", desc: "Vendez des bons cadeaux depuis le site", price: 6 },
      { id: "vente_produits", name: "Vente de produits en ligne", desc: "Boutique pour vos soins, shampoings, cosmétiques…", price: 12 },
    ],
  },
  restauration: {
    label: "Restauration", icon: "🍽️",
    options: [
      { id: "qr_table", name: "QR code commande à table", desc: "Les clients scannent le QR code et commandent depuis leur table", price: 15, tag: "Populaire" },
      { id: "click_collect", name: "Click & collect", desc: "Commande en ligne, retrait sur place", price: 12 },
      { id: "livraison", name: "Commande en livraison", desc: "Zones, frais et suivi de livraison sans commission", price: 15 },
      { id: "menu_digital", name: "Menu digital interactif", desc: "Carte avec photos, modifiable par vous", price: 5 },
      { id: "resa_table", name: "Réservation de table", desc: "Réservations en ligne avec confirmation", price: 10 },
      { id: "paiement", name: "Paiement en ligne", desc: "CB, Apple Pay, Google Pay", price: 8 },
      { id: "ecran_cuisine", name: "Écran commandes cuisine", desc: "Les commandes arrivent en direct en cuisine", price: 10 },
      { id: "allergenes", name: "Affichage allergènes", desc: "Conforme à la réglementation", price: 2 },
      { id: "fidelite", name: "Carte de fidélité digitale", desc: "Points et récompenses pour vos habitués", price: 5 },
      { id: "privatisation", name: "Demande de privatisation / traiteur", desc: "Formulaire pour événements et groupes", price: 4 },
    ],
  },
  commerce: {
    label: "Commerce & boutique", icon: "🛍️",
    options: [
      { id: "eshop", name: "Boutique en ligne (e-commerce)", desc: "Catalogue, panier, paiement sécurisé", price: 20, tag: "Populaire" },
      { id: "click_collect", name: "Click & collect", desc: "Commande en ligne, retrait en magasin", price: 10 },
      { id: "stock", name: "Gestion des stocks", desc: "Stock synchronisé, alertes rupture", price: 8 },
      { id: "paiement", name: "Paiement en ligne", desc: "CB, Apple Pay, Google Pay, PayPal", price: 8 },
      { id: "promo", name: "Codes promo & soldes", desc: "Créez vos réductions en 2 clics", price: 4 },
      { id: "cartes_cadeaux", name: "Cartes cadeaux en ligne", desc: "Vendez des bons cadeaux depuis le site", price: 6 },
      { id: "fidelite", name: "Programme de fidélité", desc: "Points et récompenses", price: 5 },
      { id: "livraison_locale", name: "Livraison locale", desc: "Livraison dans votre ville avec créneaux", price: 8 },
    ],
  },
  sante: {
    label: "Santé & paramédical", icon: "🩺",
    options: [
      { id: "rdv_admin", name: "Prise de rendez-vous + panel admin", desc: "Agenda en ligne, motifs de consultation, gestion des créneaux", price: 15, tag: "Populaire" },
      { id: "rappel_sms", name: "Rappels SMS automatiques", desc: "Moins de rendez-vous non honorés", price: 6 },
      { id: "teleconsult", name: "Téléconsultation vidéo", desc: "Consultations à distance sécurisées", price: 12 },
      { id: "pre_consult", name: "Questionnaire pré-consultation", desc: "Le patient remplit ses infos avant le RDV", price: 5 },
      { id: "infos_pratiques", name: "Pages infos pratiques", desc: "Tarifs, remboursements, accès PMR, parking", price: 2 },
      { id: "paiement", name: "Paiement en ligne", desc: "Paiement à la réservation ou après la séance", price: 8 },
    ],
  },
  sport: {
    label: "Sport & loisirs", icon: "🏋️",
    options: [
      { id: "planning", name: "Planning & réservation de cours", desc: "Places limitées, liste d'attente, annulation", price: 12, tag: "Populaire" },
      { id: "abonnements", name: "Abonnements en ligne", desc: "Vente d'abonnements et de cartes de séances", price: 15 },
      { id: "espace_membre", name: "Espace membre", desc: "Profil, historique, programmes d'entraînement", price: 10 },
      { id: "paiement", name: "Paiement en ligne", desc: "CB, prélèvement mensuel", price: 8 },
      { id: "coachs", name: "Pages coachs", desc: "Présentation de l'équipe et spécialités", price: 3 },
      { id: "essai", name: "Réservation séance d'essai", desc: "Captez de nouveaux clients facilement", price: 4 },
    ],
  },
  artisan: {
    label: "Artisans & BTP", icon: "🛠️",
    options: [
      { id: "devis", name: "Demande de devis en ligne", desc: "Formulaire détaillé avec envoi de photos", price: 8, tag: "Populaire" },
      { id: "realisations", name: "Galerie de chantiers", desc: "Avant / après de vos réalisations", price: 4 },
      { id: "zone", name: "Carte de zone d'intervention", desc: "Villes et départements couverts", price: 3 },
      { id: "urgence", name: "Bouton urgence 24h/24", desc: "Appel direct mis en avant sur mobile", price: 2 },
      { id: "rdv_admin", name: "Prise de rendez-vous + panel admin", desc: "Créneaux d'intervention réservables en ligne", price: 10 },
      { id: "certifs", name: "Certifications & garanties", desc: "RGE, Qualibat, décennale mises en valeur", price: 2 },
    ],
  },
  auto: {
    label: "Auto, moto & transport", icon: "🚗",
    options: [
      { id: "rdv_atelier", name: "Prise de RDV atelier + panel admin", desc: "Révision, pneus, contrôle… réservés en ligne", price: 12, tag: "Populaire" },
      { id: "devis", name: "Devis en ligne", desc: "Formulaire avec immatriculation et photos", price: 8 },
      { id: "catalogue_vehicules", name: "Catalogue de véhicules", desc: "Véhicules à vendre avec filtres et photos", price: 10 },
      { id: "location", name: "Réservation de location", desc: "Disponibilités, caution, paiement", price: 15 },
      { id: "calcul_course", name: "Calcul de prix de course", desc: "Estimation selon le trajet (VTC, taxi, transport)", price: 10 },
      { id: "paiement", name: "Paiement en ligne", desc: "CB, Apple Pay, Google Pay", price: 8 },
    ],
  },
  immobilier: {
    label: "Immobilier & habitat", icon: "🏠",
    options: [
      { id: "biens", name: "Catalogue de biens avec filtres", desc: "Prix, surface, ville, nombre de pièces…", price: 15, tag: "Populaire" },
      { id: "visite_virtuelle", name: "Visite virtuelle 360°", desc: "Intégration de visites immersives", price: 10 },
      { id: "estimation", name: "Estimation en ligne", desc: "Formulaire d'estimation pour capter des vendeurs", price: 8 },
      { id: "alertes", name: "Alertes e-mail acheteurs", desc: "Prévenez vos clients des nouveaux biens", price: 5 },
      { id: "rdv_admin", name: "Prise de rendez-vous visites", desc: "Créneaux de visite réservables", price: 10 },
    ],
  },
  services: {
    label: "Services aux entreprises", icon: "💼",
    options: [
      { id: "rdv_admin", name: "Prise de rendez-vous + panel admin", desc: "Appels découverte, consultations, rendez-vous", price: 12 },
      { id: "espace_client", name: "Espace client sécurisé", desc: "Partage de documents et suivi de dossiers", price: 12, tag: "Populaire" },
      { id: "devis", name: "Formulaire de devis", desc: "Qualifiez vos demandes entrantes", price: 5 },
      { id: "paiement", name: "Paiement de factures en ligne", desc: "Vos clients règlent par CB", price: 8 },
      { id: "temoignages", name: "Études de cas & références", desc: "Mettez en avant vos clients", price: 3 },
    ],
  },
  hebergement_tourisme: {
    label: "Hôtellerie & tourisme", icon: "🏨",
    options: [
      { id: "resa_chambres", name: "Réservation + calendrier des dispos", desc: "Réservation directe sans commission", price: 20, tag: "Populaire" },
      { id: "synchro", name: "Synchro Booking / Airbnb", desc: "Calendriers synchronisés, zéro double réservation", price: 10 },
      { id: "paiement", name: "Paiement & caution en ligne", desc: "Acompte, solde, caution", price: 8 },
      { id: "visite_virtuelle", name: "Visite virtuelle 360°", desc: "Montrez chaque chambre", price: 10 },
      { id: "activites", name: "Guide local & activités", desc: "Que faire autour de chez vous", price: 3 },
    ],
  },
  evenementiel: {
    label: "Événementiel & créatifs", icon: "📸",
    options: [
      { id: "portfolio", name: "Portfolio haute qualité", desc: "Galeries photo/vidéo optimisées", price: 4, tag: "Populaire" },
      { id: "devis", name: "Demande de devis", desc: "Date, lieu, type d'événement, budget", price: 8 },
      { id: "dispos", name: "Calendrier de disponibilités", desc: "Dates libres / réservées visibles", price: 8 },
      { id: "galerie_privee", name: "Galeries privées clients", desc: "Livraison des photos protégée par mot de passe", price: 8 },
      { id: "paiement", name: "Acompte en ligne", desc: "Bloquez la date avec un acompte", price: 8 },
    ],
  },
  education: {
    label: "Éducation & formation", icon: "🎓",
    options: [
      { id: "inscription", name: "Inscriptions en ligne", desc: "Dossier d'inscription dématérialisé", price: 10, tag: "Populaire" },
      { id: "espace_eleve", name: "Espace élève / parents", desc: "Cours, documents, suivi", price: 12 },
      { id: "planning", name: "Planning des cours", desc: "Emploi du temps et réservation", price: 6 },
      { id: "paiement", name: "Paiement en ligne", desc: "Paiement en plusieurs fois", price: 8 },
      { id: "elearning", name: "Cours en ligne (e-learning)", desc: "Vidéos et modules accessibles aux inscrits", price: 15 },
    ],
  },
  animaux: {
    label: "Animaux", icon: "🐾",
    options: [
      { id: "rdv_admin", name: "Prise de rendez-vous + panel admin", desc: "Toilettage, consultation, garde", price: 12, tag: "Populaire" },
      { id: "fiche_animal", name: "Fiche animal client", desc: "Race, poids, besoins particuliers", price: 4 },
      { id: "rappel_sms", name: "Rappels SMS automatiques", desc: "Vaccins, rendez-vous", price: 6 },
      { id: "portfolio", name: "Galerie photos", desc: "Les petits clients après passage", price: 3 },
      { id: "eshop", name: "Boutique accessoires", desc: "Vente de produits en ligne", price: 12 },
    ],
  },
  association: {
    label: "Associations & culture", icon: "🤝",
    options: [
      { id: "adhesion", name: "Adhésion en ligne", desc: "Inscription et cotisation en ligne", price: 8, tag: "Populaire" },
      { id: "dons", name: "Dons en ligne", desc: "Collecte de dons sécurisée", price: 6 },
      { id: "agenda", name: "Agenda des événements", desc: "Événements avec inscription", price: 4 },
      { id: "billetterie", name: "Billetterie", desc: "Vente de billets avec QR code", price: 10 },
      { id: "espace_membre", name: "Espace membres", desc: "Contenus réservés aux adhérents", price: 8 },
    ],
  },
  autre: {
    label: "Autre activité", icon: "✨",
    options: [
      { id: "rdv_admin", name: "Prise de rendez-vous + panel admin", desc: "Agenda en ligne pour vos clients", price: 12 },
      { id: "devis", name: "Demande de devis", desc: "Formulaire de devis détaillé", price: 5 },
      { id: "eshop", name: "Boutique en ligne", desc: "Vente de produits ou services", price: 20 },
      { id: "paiement", name: "Paiement en ligne", desc: "CB, Apple Pay, Google Pay", price: 8 },
      { id: "portfolio", name: "Galerie / portfolio", desc: "Montrez votre travail", price: 4 },
      { id: "espace_client", name: "Espace client", desc: "Accès sécurisé pour vos clients", price: 10 },
    ],
  },
};

// Options spécifiques à un métier précis (en plus de celles de la catégorie)
const SPECIFIC = {
  tatouage: [
    { id: "portfolio_artistes", name: "Portfolio par tatoueur", desc: "Chaque artiste a sa galerie et son style", price: 5, tag: "Idéal tattoo" },
    { id: "projet_tattoo", name: "Formulaire projet + envoi d'images", desc: "Zone, taille, références, budget", price: 4 },
    { id: "consentement", name: "Fiche de consentement en ligne", desc: "Signée avant la séance, archivée", price: 4 },
    { id: "flash", name: "Flash days & dessins dispo", desc: "Réservation directe des flashs", price: 4 },
  ],
  barbier: [
    { id: "file_attente", name: "File d'attente en direct", desc: "Les clients voient l'attente et prennent un ticket", price: 8, tag: "Idéal barber" },
  ],
  fastfood: [
    { id: "borne", name: "Mode borne de commande", desc: "Le site sert aussi de borne en caisse sur tablette", price: 10, tag: "Idéal fast-food" },
    { id: "menus_compo", name: "Menus composables", desc: "Choix boisson, sauce, suppléments", price: 5 },
  ],
  pizzeria: [
    { id: "menus_compo", name: "Pizzas personnalisables", desc: "Taille, base, suppléments", price: 5, tag: "Idéal pizzeria" },
  ],
  bar: [
    { id: "evenements_bar", name: "Agenda soirées & concerts", desc: "Programmation et réservation", price: 4 },
  ],
  boulangerie: [
    { id: "precommande", name: "Précommande gâteaux & pains", desc: "Commandes spéciales avec date de retrait", price: 8, tag: "Idéal boulangerie" },
  ],
  traiteur: [
    { id: "devis_event", name: "Devis événement en ligne", desc: "Nombre de personnes, menu, date", price: 6, tag: "Idéal traiteur" },
  ],
  hotel: [
    { id: "upsell", name: "Options séjour (petit-déj, spa…)", desc: "Vendez des extras à la réservation", price: 5 },
  ],
  photographe: [
    { id: "boutique_tirages", name: "Vente de tirages", desc: "Les clients commandent leurs photos imprimées", price: 8 },
  ],
  auto_ecole: [
    { id: "resa_lecons", name: "Réservation des leçons de conduite", desc: "Planning moniteurs et élèves", price: 12, tag: "Idéal auto-école" },
  ],
};

// Liste des types d'entreprise (nom, catégorie, emoji, clé spécifique, mots-clés)
const BUSINESSES = [
  // Beauté
  ["Salon de coiffure", "beaute", "💇", null, "coiffeur coiffeuse cheveux"],
  ["Barbier", "beaute", "💈", "barbier", "barber barbe"],
  ["Salon de tatouage", "beaute", "🖋️", "tatouage", "tattoo tatoueur"],
  ["Studio de piercing", "beaute", "💎", "tatouage", "piercing"],
  ["Institut de beauté", "beaute", "💅", null, "esthetique soins visage epilation"],
  ["Onglerie / prothésiste ongulaire", "beaute", "💅", null, "ongles nail manucure"],
  ["Spa & massage", "beaute", "🧖", null, "massage hammam detente"],
  ["Maquilleuse professionnelle", "beaute", "💄", null, "makeup maquillage"],
  ["Extensions de cils & sourcils", "beaute", "👁️", null, "cils brow lash"],
  ["Coiffeur à domicile", "beaute", "🚐", null, "domicile coiffure"],
  ["Bronzage / UV", "beaute", "☀️", null, "solarium"],
  ["Socio-esthéticienne", "beaute", "🌸", null, ""],
  // Restauration
  ["Restaurant", "restauration", "🍽️", null, "resto brasserie bistrot"],
  ["Fast-food", "restauration", "🍔", "fastfood", "fastfood snack burger"],
  ["Burger", "restauration", "🍔", "fastfood", "burger smash"],
  ["Kebab / tacos", "restauration", "🌯", "fastfood", "kebab tacos snack"],
  ["Pizzeria", "restauration", "🍕", "pizzeria", "pizza"],
  ["Restaurant de sushis / japonais", "restauration", "🍣", null, "sushi japonais ramen"],
  ["Restaurant asiatique", "restauration", "🥡", null, "chinois thai vietnamien wok"],
  ["Restaurant africain", "restauration", "🍲", null, "africain senegalais"],
  ["Restaurant oriental", "restauration", "🫓", null, "marocain libanais couscous"],
  ["Crêperie", "restauration", "🥞", null, "crepe galette"],
  ["Boulangerie", "restauration", "🥖", "boulangerie", "pain viennoiserie"],
  ["Pâtisserie", "restauration", "🧁", "boulangerie", "gateau patissier"],
  ["Café / coffee shop", "restauration", "☕", null, "cafe coffee salon de the"],
  ["Bar / pub", "restauration", "🍻", "bar", "bar pub cocktail"],
  ["Bar à chicha / lounge", "restauration", "💨", "bar", "chicha lounge"],
  ["Glacier", "restauration", "🍦", null, "glace"],
  ["Food truck", "restauration", "🚚", "fastfood", "camion foodtruck"],
  ["Traiteur", "restauration", "🥘", "traiteur", "traiteur buffet"],
  ["Dark kitchen / livraison uniquement", "restauration", "🛵", "fastfood", "livraison darkkitchen"],
  ["Bubble tea / jus", "restauration", "🧋", "fastfood", "bubble tea smoothie jus"],
  // Commerce
  ["Boutique de vêtements", "commerce", "👕", null, "mode pret a porter friperie"],
  ["Boutique de chaussures / sneakers", "commerce", "👟", null, "sneakers chaussure"],
  ["Fleuriste", "commerce", "💐", null, "fleurs"],
  ["Épicerie / supérette", "commerce", "🛒", null, "epicerie alimentation"],
  ["Épicerie fine / produits du monde", "commerce", "🫒", null, "epicerie fine"],
  ["Boucherie / charcuterie", "commerce", "🥩", null, "boucher halal"],
  ["Primeur", "commerce", "🍎", null, "fruits legumes"],
  ["Fromagerie", "commerce", "🧀", null, "fromage"],
  ["Caviste", "commerce", "🍷", null, "vin cave"],
  ["Bijouterie", "commerce", "💍", null, "bijoux montre"],
  ["Librairie", "commerce", "📚", null, "livres"],
  ["Opticien", "commerce", "👓", null, "lunettes"],
  ["Magasin de téléphonie / réparation", "commerce", "📱", null, "telephone reparation ecran"],
  ["Magasin d'informatique", "commerce", "💻", null, "ordinateur pc"],
  ["Boutique de cosmétiques", "commerce", "🧴", null, "cosmetique parfum"],
  ["Magasin de déco / meubles", "commerce", "🛋️", null, "decoration meuble"],
  ["Tabac / presse", "commerce", "📰", null, "tabac presse"],
  ["CBD shop", "commerce", "🌿", null, "cbd"],
  ["Vape shop", "commerce", "💨", null, "cigarette electronique vape"],
  ["Magasin de jouets", "commerce", "🧸", null, "jouets"],
  ["Créateur / artisan d'art", "commerce", "🎨", null, "createur fait main"],
  ["E-commerce (vente en ligne uniquement)", "commerce", "📦", null, "ecommerce dropshipping boutique en ligne"],
  // Santé
  ["Médecin généraliste", "sante", "🩺", null, "docteur"],
  ["Dentiste", "sante", "🦷", null, "dentaire orthodontiste"],
  ["Kinésithérapeute", "sante", "💪", null, "kine"],
  ["Ostéopathe", "sante", "🦴", null, "osteo"],
  ["Psychologue", "sante", "🧠", null, "psy therapeute"],
  ["Infirmier(e) libéral(e)", "sante", "💉", null, "infirmier"],
  ["Pharmacie", "sante", "💊", null, "pharmacien"],
  ["Naturopathe / sophrologue", "sante", "🌱", null, "naturopathie sophrologie hypnose"],
  ["Diététicien / nutritionniste", "sante", "🥗", null, "nutrition"],
  ["Orthophoniste", "sante", "🗣️", null, ""],
  ["Podologue", "sante", "🦶", null, ""],
  ["Sage-femme", "sante", "🤰", null, ""],
  // Sport
  ["Salle de sport", "sport", "🏋️", null, "fitness musculation gym"],
  ["Coach sportif", "sport", "🏃", null, "coaching personnel"],
  ["Studio de yoga / pilates", "sport", "🧘", null, "yoga pilates"],
  ["Club de boxe / arts martiaux", "sport", "🥊", null, "boxe mma judo karate"],
  ["École de danse", "sport", "💃", null, "danse"],
  ["Club de foot / sport collectif", "sport", "⚽", null, "football basket club"],
  ["Escape game", "sport", "🔐", null, "escape"],
  ["Salle de jeux / bowling / laser game", "sport", "🎳", null, "bowling laser"],
  ["Padel / tennis / five", "sport", "🎾", null, "padel tennis foot5"],
  // Artisans
  ["Plombier", "artisan", "🔧", null, "plomberie"],
  ["Électricien", "artisan", "⚡", null, "electricite"],
  ["Maçon", "artisan", "🧱", null, "maconnerie"],
  ["Peintre en bâtiment", "artisan", "🖌️", null, "peinture"],
  ["Menuisier / ébéniste", "artisan", "🪚", null, "menuiserie bois"],
  ["Couvreur", "artisan", "🏠", null, "toiture"],
  ["Paysagiste / jardinier", "artisan", "🌳", null, "jardin espaces verts"],
  ["Serrurier", "artisan", "🔑", null, "serrurerie"],
  ["Chauffagiste / climatisation", "artisan", "🔥", null, "chauffage clim"],
  ["Carreleur", "artisan", "🔲", null, "carrelage"],
  ["Plaquiste", "artisan", "📐", null, "placo"],
  ["Entreprise de rénovation", "artisan", "🏗️", null, "renovation travaux btp"],
  ["Cuisiniste", "artisan", "🍳", null, "cuisine"],
  ["Pisciniste", "artisan", "🏊", null, "piscine"],
  ["Multiservice / bricolage", "artisan", "🧰", null, "homme toutes mains"],
  // Auto
  ["Garage automobile", "auto", "🔩", null, "mecanique garage"],
  ["Carrosserie", "auto", "🚙", null, "carrossier"],
  ["Lavage auto / detailing", "auto", "🧽", null, "lavage nettoyage voiture"],
  ["Auto-école", "auto", "🚦", "auto_ecole", "permis"],
  ["VTC", "auto", "🚘", null, "chauffeur"],
  ["Taxi", "auto", "🚕", null, ""],
  ["Location de voitures", "auto", "🔑", null, "location"],
  ["Vente de véhicules d'occasion", "auto", "🚗", null, "occasion"],
  ["Garage moto / scooter", "auto", "🏍️", null, "moto scooter"],
  ["Déménagement / transport", "auto", "📦", null, "demenageur"],
  // Immobilier
  ["Agence immobilière", "immobilier", "🏡", null, "immo"],
  ["Architecte", "immobilier", "📏", null, ""],
  ["Décorateur d'intérieur", "immobilier", "🪴", null, "deco interieur"],
  ["Diagnostiqueur immobilier", "immobilier", "📋", null, "diagnostic"],
  ["Conciergerie Airbnb", "immobilier", "🛎️", null, "conciergerie"],
  // Services pro
  ["Avocat", "services", "⚖️", null, "cabinet juridique"],
  ["Expert-comptable", "services", "📊", null, "comptabilite"],
  ["Notaire", "services", "📜", null, ""],
  ["Consultant / freelance", "services", "💼", null, "consultant"],
  ["Agence marketing / communication", "services", "📣", null, "marketing pub"],
  ["Courtier / assurance", "services", "🛡️", null, "assurance credit"],
  ["Entreprise de nettoyage", "services", "🧹", null, "menage nettoyage"],
  ["Aide à domicile", "services", "🤲", null, "service a la personne"],
  ["Sécurité / gardiennage", "services", "🦺", null, "agent securite"],
  ["Pressing / laverie", "services", "👔", null, "pressing laverie"],
  ["Couturier / retouches", "services", "🧵", null, "couture retouche"],
  ["Imprimerie", "services", "🖨️", null, "impression"],
  ["Pompes funèbres", "services", "🕊️", null, "funeraire"],
  // Hôtellerie
  ["Hôtel", "hebergement_tourisme", "🏨", "hotel", ""],
  ["Gîte / chambre d'hôtes", "hebergement_tourisme", "🛏️", "hotel", "gite"],
  ["Camping", "hebergement_tourisme", "⛺", null, ""],
  ["Location saisonnière", "hebergement_tourisme", "🏖️", null, "airbnb"],
  ["Agence de voyage", "hebergement_tourisme", "✈️", null, "voyage"],
  ["Guide touristique / activités", "hebergement_tourisme", "🗺️", null, "tourisme visite"],
  // Événementiel
  ["Photographe", "evenementiel", "📸", "photographe", "photo"],
  ["Vidéaste", "evenementiel", "🎥", null, "video drone"],
  ["DJ", "evenementiel", "🎧", null, "dj musique"],
  ["Wedding planner", "evenementiel", "💒", null, "mariage"],
  ["Salle de réception", "evenementiel", "🎉", null, "salle fete"],
  ["Décoration événementielle", "evenementiel", "🎈", null, "ballons deco"],
  ["Artiste / musicien", "evenementiel", "🎤", null, "chanteur groupe rappeur"],
  ["Graphiste / designer", "evenementiel", "🎨", null, "graphisme"],
  // Éducation
  ["Soutien scolaire", "education", "📖", null, "cours particuliers"],
  ["École de musique", "education", "🎹", null, "musique"],
  ["Crèche / garde d'enfants", "education", "👶", null, "creche nounou"],
  ["Centre de formation", "education", "🎓", null, "formation"],
  ["Cours de langues", "education", "🌍", null, "anglais langue"],
  // Animaux
  ["Toiletteur", "animaux", "🐩", null, "toilettage chien"],
  ["Vétérinaire", "animaux", "🐕", null, "veto"],
  ["Pension / garde d'animaux", "animaux", "🐈", null, "pet sitter"],
  ["Éducateur canin", "animaux", "🦮", null, "dressage"],
  ["Animalerie", "animaux", "🐠", null, ""],
  // Association
  ["Association", "association", "🤝", null, "asso"],
  ["Lieu de culte", "association", "🕌", null, "eglise mosquee"],
  ["Club / collectif", "association", "👥", null, ""],
  ["Musée / galerie d'art", "association", "🖼️", null, "musee galerie"],
].map(([name, cat, icon, spec, kw]) => ({ name, cat, icon, spec, kw }));

/* =========================================================
   Explications des options (bouton "?")
   Modifie les textes ici si tu veux les changer.
   ========================================================= */
const OPTION_HELP = {
  // Options générales
  hebergement: "C'est ce qui met votre site en ligne, 24h/24. On s'occupe du serveur, de la sécurité (le petit cadenas « https » dans le navigateur) et des sauvegardes : vous n'avez rien à gérer.",
  domaine: "Votre propre adresse internet, par exemple « salon-lea.fr ». Plus facile à retenir, plus pro sur une carte de visite, et ça aide à être trouvé sur Google.",
  email: "Des adresses e-mail à votre nom, comme contact@votre-entreprise.fr, au lieu d'une adresse Gmail. Ça inspire tout de suite plus confiance à vos clients.",
  maintenance: "On garde votre site à jour et sécurisé, et vous nous demandez les changements quand vous voulez : nouveaux horaires, nouveaux tarifs, nouvelles photos… On s'en occupe.",
  seo: "On optimise votre site pour qu'il remonte dans Google quand quelqu'un cherche votre métier dans votre ville (par exemple « coiffeur Lyon 3 »).",
  fiche_google: "On crée et on gère votre fiche sur Google Maps : horaires, photos, numéro, lien vers votre site. C'est souvent la première chose que voient vos clients.",
  avis: "Vos meilleurs avis Google s'affichent automatiquement sur votre site. Les nouveaux visiteurs voient que d'autres clients sont satisfaits.",
  multilingue: "Une version de votre site dans une autre langue (anglais, espagnol…), avec un bouton pour changer de langue. Idéal si vous avez des clients touristes ou étrangers.",
  blog: "Un espace « Actualités » où vous publiez vous-même vos nouveautés, promos ou événements. Ça montre que votre entreprise est active et ça aide sur Google.",
  pages_sup: "Le site de base comprend 5 pages. Avec cette option, vous passez à 10 pages, pour présenter plus de services, une équipe, des réalisations…",
  whatsapp: "Un bouton qui reste visible en bas de l'écran : en un clic, le client vous écrit sur WhatsApp ou vous appelle. Parfait sur téléphone.",
  newsletter: "Vos clients s'inscrivent avec leur e-mail sur le site, et vous pouvez leur envoyer vos promos et nouveautés. Un bon moyen de les faire revenir.",
  stats: "Chaque mois, vous voyez combien de personnes ont visité votre site, d'où elles viennent et ce qu'elles ont regardé.",
  chatbot: "Un assistant automatique répond aux questions fréquentes de vos visiteurs (horaires, tarifs, adresse…), même la nuit et le week-end.",
  logo: "On crée votre logo, ou on modernise celui que vous avez, avec des versions adaptées à vos réseaux sociaux (photo de profil, bannière…).",
  rgpd: "Le bandeau cookies, les mentions légales et la politique de confidentialité, rédigés et mis en place pour vous aider à être en règle.",

  // Rendez-vous & clients
  rdv_admin: "Vos clients choisissent un créneau libre et réservent en ligne, 24h/24. Vous, vous avez un espace admin pour voir votre agenda, déplacer ou bloquer des créneaux.",
  rappel_sms: "Le client reçoit automatiquement un SMS la veille de son rendez-vous. Résultat : beaucoup moins d'oublis et de rendez-vous manqués.",
  acompte: "Le client paie une partie de la prestation au moment de réserver. Il est engagé, et vous êtes protégé si jamais il ne vient pas.",
  multi_employes: "Chaque membre de votre équipe a son propre planning. Le client peut choisir avec qui il veut prendre rendez-vous.",
  carte_prestations: "La liste de vos services avec leurs prix et leur durée, bien présentée et facile à mettre à jour.",
  portfolio: "Une galerie photo de votre travail (avant / après, créations, événements…). Rien de tel pour donner envie aux nouveaux clients.",
  fidelite: "Vos clients cumulent des points à chaque visite ou commande et débloquent des récompenses. Ça les encourage à revenir chez vous.",
  cartes_cadeaux: "Vos clients achètent des bons cadeaux directement sur le site pour les offrir. Idéal pour les fêtes et les anniversaires.",
  vente_produits: "Une petite boutique sur votre site pour vendre vos produits (soins, shampoings, cosmétiques…) avec paiement en ligne.",
  paiement: "Vos clients paient directement sur le site par carte bancaire, Apple Pay ou Google Pay, de façon sécurisée. L'argent arrive sur votre compte bancaire.",
  devis: "Un formulaire détaillé où le client décrit son besoin et peut joindre des photos. Vous recevez des demandes complètes, prêtes à chiffrer.",
  espace_client: "Chaque client a un espace privé avec mot de passe pour retrouver ses documents, factures ou le suivi de son dossier.",

  // Restauration
  qr_table: "Un QR code est posé sur chaque table. Le client le scanne avec son téléphone, voit votre carte et passe sa commande directement sur le site, sans attendre le serveur. La commande vous arrive avec le numéro de la table.",
  click_collect: "Le client commande en ligne et choisit une heure de retrait. Il passe récupérer sa commande sans faire la queue.",
  livraison: "Les clients commandent sur votre site et se font livrer. Vous choisissez vos zones et vos frais, et vous ne payez pas de commission aux plateformes.",
  menu_digital: "Votre carte en ligne avec des photos des plats. Vous la modifiez vous-même en quelques secondes (prix, plat du jour, rupture…).",
  resa_table: "Les clients réservent une table en ligne en choisissant la date, l'heure et le nombre de personnes. Vous recevez la réservation tout de suite.",
  ecran_cuisine: "Les commandes du site (table, à emporter, livraison) s'affichent en direct sur une tablette ou un écran en cuisine. Plus de bons papier perdus.",
  allergenes: "Les allergènes de chaque plat sont clairement affichés sur votre carte en ligne, comme l'exige la réglementation.",
  privatisation: "Un formulaire pour les groupes et les événements (anniversaires, repas d'entreprise…) : date, nombre de personnes, budget.",
  borne: "Le site peut aussi servir de borne de commande sur une tablette au comptoir : le client commande seul, comme dans les grandes chaînes.",
  menus_compo: "Le client compose sa commande lui-même : taille, base, sauce, boisson, suppléments… Le prix se calcule automatiquement.",
  evenements_bar: "Un agenda de vos soirées, concerts et matchs diffusés, avec la possibilité de réserver sa place.",
  precommande: "Les clients commandent à l'avance leurs gâteaux, pains spéciaux ou plateaux, avec une date et une heure de retrait.",
  devis_event: "Le client indique la date, le nombre d'invités et le type de menu souhaité, et vous recevez une demande prête à chiffrer.",

  // Commerce
  eshop: "Une vraie boutique en ligne : vos produits avec photos et prix, un panier et le paiement sécurisé. Vous vendez même quand votre magasin est fermé.",
  stock: "Les quantités se mettent à jour à chaque vente. Un produit épuisé n'est plus vendable, et vous êtes prévenu quand le stock est bas.",
  promo: "Vous créez vous-même des codes de réduction (-10 %, livraison offerte…) et des périodes de soldes en quelques clics.",
  livraison_locale: "Vous livrez vos clients dans votre ville, et ils choisissent un créneau de livraison au moment de commander.",

  // Santé
  teleconsult: "Des consultations à distance par vidéo, de façon sécurisée. Le patient se connecte simplement depuis son téléphone ou son ordinateur.",
  pre_consult: "Avant le rendez-vous, le patient remplit un questionnaire (motif, antécédents…). Vous gagnez du temps pendant la consultation.",
  infos_pratiques: "Des pages claires sur vos tarifs, les remboursements, l'accès (parking, transports, accès handicapé). Moins d'appels pour des questions simples.",

  // Sport & éducation
  planning: "Le planning de vos cours en ligne. Les clients réservent leur place, et une liste d'attente se crée automatiquement quand c'est complet.",
  abonnements: "Vos clients s'abonnent ou achètent des cartes de séances directement sur le site, avec paiement en ligne.",
  espace_membre: "Un espace privé pour vos membres : leur profil, leur historique, leurs réservations ou des contenus réservés.",
  coachs: "Une page pour présenter chaque coach ou membre de l'équipe : photo, spécialités, parcours.",
  essai: "Un formulaire pour réserver une séance d'essai. Un excellent moyen d'attirer de nouveaux clients.",
  inscription: "Les élèves ou leurs parents remplissent le dossier d'inscription en ligne. Fini les papiers à ressaisir.",
  espace_eleve: "Un espace privé où élèves et parents retrouvent les cours, les documents et le suivi.",
  elearning: "Mettez en ligne des vidéos et des modules de cours, accessibles uniquement aux personnes inscrites.",

  // Artisans
  realisations: "Une galerie photo de vos chantiers, avec des avant / après. C'est ce qui rassure le plus un client avant de vous appeler.",
  zone: "Une carte qui montre les villes et départements où vous intervenez. Le client voit tout de suite si vous venez chez lui.",
  urgence: "Un gros bouton « Appel urgence » bien visible sur téléphone, pour les dépannages rapides.",
  certifs: "Vos labels et assurances (RGE, Qualibat, garantie décennale…) mis en avant pour rassurer vos clients.",

  // Auto & transport
  rdv_atelier: "Vos clients réservent en ligne leur révision, changement de pneus ou contrôle. Vous gérez les créneaux de l'atelier depuis votre espace admin.",
  catalogue_vehicules: "Vos véhicules à vendre avec photos, prix et caractéristiques, et des filtres (marque, prix, kilométrage…).",
  location: "Les clients voient les véhicules disponibles, choisissent leurs dates, et réservent avec paiement et caution en ligne.",
  calcul_course: "Le client entre son adresse de départ et d'arrivée, et le prix de la course s'affiche automatiquement avant de réserver.",
  resa_lecons: "Les élèves réservent leurs heures de conduite en ligne selon les disponibilités des moniteurs.",

  // Immobilier & hôtellerie
  biens: "Tous vos biens en ligne avec photos, et des filtres (prix, surface, ville, nombre de pièces) pour que les clients trouvent vite.",
  visite_virtuelle: "Une visite en 360° : on se déplace dans les pièces depuis son téléphone ou son ordinateur, comme si on y était.",
  estimation: "Un formulaire d'estimation pour que les propriétaires vous contactent. Un excellent moyen de trouver de nouveaux biens à vendre.",
  alertes: "Les clients sont prévenus par e-mail dès qu'un nouveau bien correspond à leur recherche.",
  resa_chambres: "Les clients voient les dates disponibles et réservent directement sur votre site, sans payer de commission aux plateformes.",
  synchro: "Vos calendriers Booking, Airbnb et de votre site se mettent à jour ensemble, pour éviter les doubles réservations.",
  activites: "Une page avec les bonnes adresses et activités autour de chez vous. Vos clients adorent, et ça aide sur Google.",
  upsell: "À la réservation, le client peut ajouter des extras (petit-déjeuner, spa, late check-out…). Plus de revenus pour vous.",

  // Événementiel & créatifs
  dispos: "Un calendrier qui montre vos dates libres et réservées. Le client voit tout de suite si vous êtes disponible le jour J.",
  galerie_privee: "Vous livrez les photos ou vidéos à vos clients dans une galerie privée protégée par mot de passe.",
  boutique_tirages: "Vos clients commandent des tirages papier de leurs photos directement depuis le site.",
  temoignages: "Des pages qui présentent vos clients et les résultats obtenus. Rien de mieux pour convaincre les prochains.",

  // Beauté spécifique
  portfolio_artistes: "Chaque tatoueur a sa propre galerie avec son style. Le client choisit l'artiste qui lui correspond.",
  projet_tattoo: "Le client décrit son projet (zone, taille, style, budget) et envoie ses images de référence avant le rendez-vous.",
  consentement: "Le client remplit et signe sa fiche de consentement en ligne avant la séance, et elle est archivée. Fini les papiers.",
  flash: "Vous publiez vos flashs disponibles et vos flash days, et les clients réservent directement le dessin qu'ils veulent.",
  file_attente: "Les clients voient en direct le temps d'attente et prennent un ticket depuis leur téléphone. Ils arrivent juste à temps.",

  // Animaux
  fiche_animal: "Une fiche pour chaque animal (race, poids, âge, besoins particuliers), remplie par le client et retrouvée à chaque visite.",

  // Associations
  adhesion: "Les membres s'inscrivent et paient leur cotisation en ligne. Vous avez la liste à jour sans rien ressaisir.",
  dons: "Un bouton pour faire un don en ligne de façon sécurisée, ponctuel ou mensuel.",
  agenda: "Tous vos événements à venir sur une page, avec la possibilité de s'y inscrire.",
  billetterie: "Vendez vos billets en ligne. Chaque acheteur reçoit un billet avec QR code à scanner à l'entrée.",
};
