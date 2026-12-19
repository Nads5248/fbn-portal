import Link from 'next/link';

const UPDATED = '2026-12-19';
const CONTACT = 'framebynadeem@gmail.com';

type Lang = 'en' | 'fr';
const T = {
  en: {
    title: 'Privacy policy', other: ['Français', '/confidentialite'], updated: 'Last updated',
    intro: 'FBN Portal is the client portal of framebynadeem, a content studio in Montréal. This policy explains what personal information the portal collects, why, where it is kept, and how you can see, correct or delete it.',
    sections: [
      ['Who is responsible', `The privacy officer of framebynadeem is Aminul (Nadeem) Goldar, co-owner. Contact: ${CONTACT}.`],
      ['What we collect', 'For client contacts and studio staff: name, email address and a hashed password, used to sign in. Messages, questionnaire answers and idea requests you send through the portal. Photos and videos you or the studio upload. For businesses that connect Facebook or Instagram: the account name, an access token, account statistics (followers, reach, engagement), comments on recent posts, and the number of unread messages. Invoices issued to your business. Technical logs (IP address and page requested) kept by our host for security.'],
      ['Information from Facebook and Instagram', 'When you connect your accounts, you approve the access in Facebook\'s own window. We use Meta\'s official API only, to publish posts you approved, to report on performance, and to flag comments and messages that need a reply. We do not sell this information, use it for advertising, or share it with anyone except as described here. Comments and usernames of members of the public are kept 30 days, then deleted automatically.'],
      ['Why we use it', 'To give you access to the portal, run the content services in your agreement, publish approved posts, report results, and bill for our services. We do not use your information for any other purpose without your consent.'],
      ['Where it is kept', 'The database and files are stored in Montréal, Quebec (Supabase, ca-central-1) and the site runs in Montréal (Vercel, yul1). These providers are companies based in the United States. Content you approve for publishing is sent to Meta Platforms. Access tokens are encrypted before they are stored.'],
      ['How long we keep it', 'For as long as your business uses the portal, plus 30 days. Invoices are kept 6 years, as tax law requires. Comment flags are deleted after 30 days.'],
      ['Your rights', `You can ask to see the information we hold about you, have it corrected, receive a copy in a common format, withdraw your consent, or have it deleted. You can disconnect Facebook and Instagram at any time on the portal's Accounts page or in your Meta settings.`],
      ['How to request deletion', `Email ${CONTACT} with the subject "Delete my data" and the email address you use in the portal. We confirm and complete the deletion within 30 days, except for records the law requires us to keep.`],
      ['Cookies', 'The portal uses only the cookies needed to keep you signed in and remember which client an admin is viewing. No advertising or analytics cookies.'],
      ['Questions and complaints', `Write to ${CONTACT}. If you are not satisfied with our answer, you can contact the Commission d'accès à l'information du Québec.`],
    ],
  },
  fr: {
    title: 'Politique de confidentialité', other: ['English', '/privacy'], updated: 'Dernière mise à jour',
    intro: 'FBN Portal est le portail client de framebynadeem, un studio de contenu à Montréal. Cette politique explique quels renseignements personnels le portail recueille, pourquoi, où ils sont conservés et comment vous pouvez les consulter, les corriger ou les faire supprimer.',
    sections: [
      ['Qui est responsable', `Le responsable de la protection des renseignements personnels de framebynadeem est Aminul (Nadeem) Goldar, copropriétaire. Contact : ${CONTACT}.`],
      ['Ce que nous recueillons', "Pour les contacts des clients et le personnel du studio : nom, adresse courriel et mot de passe chiffré, pour la connexion. Les messages, réponses aux questionnaires et demandes d'idées envoyés par le portail. Les photos et vidéos téléversées par vous ou le studio. Pour les entreprises qui connectent Facebook ou Instagram : le nom du compte, un jeton d'accès, les statistiques du compte (abonnés, portée, engagement), les commentaires des publications récentes et le nombre de messages non lus. Les factures émises à votre entreprise. Les journaux techniques (adresse IP et page demandée) conservés par notre hébergeur pour la sécurité."],
      ['Renseignements provenant de Facebook et Instagram', "Lorsque vous connectez vos comptes, vous approuvez l'accès dans la fenêtre de Facebook. Nous utilisons uniquement l'API officielle de Meta, pour publier les publications que vous avez approuvées, rendre compte des résultats et signaler les commentaires et messages qui demandent une réponse. Nous ne vendons pas ces renseignements, ne les utilisons pas à des fins publicitaires et ne les communiquons à personne sauf comme décrit ici. Les commentaires et noms d'utilisateur du public sont conservés 30 jours, puis supprimés automatiquement."],
      ['Pourquoi nous les utilisons', "Pour vous donner accès au portail, fournir les services de contenu prévus à votre entente, publier les publications approuvées, rendre compte des résultats et facturer nos services. Nous n'utilisons pas vos renseignements à d'autres fins sans votre consentement."],
      ['Où ils sont conservés', 'La base de données et les fichiers sont hébergés à Montréal, au Québec (Supabase, ca-central-1), et le site fonctionne à Montréal (Vercel, yul1). Ces fournisseurs sont des entreprises établies aux États-Unis. Le contenu que vous approuvez pour publication est transmis à Meta Platforms. Les jetons d\'accès sont chiffrés avant d\'être conservés.'],
      ['Durée de conservation', "Tant que votre entreprise utilise le portail, plus 30 jours. Les factures sont conservées 6 ans, comme l'exige la loi fiscale. Les signalements de commentaires sont supprimés après 30 jours."],
      ['Vos droits', "Vous pouvez demander à consulter les renseignements que nous détenons à votre sujet, les faire corriger, en recevoir une copie dans un format courant, retirer votre consentement ou les faire supprimer. Vous pouvez déconnecter Facebook et Instagram en tout temps à la page Comptes du portail ou dans vos paramètres Meta."],
      ['Demander la suppression', `Écrivez à ${CONTACT} avec l'objet « Supprimer mes données » et l'adresse courriel utilisée dans le portail. Nous confirmons et effectuons la suppression dans les 30 jours, sauf pour les documents que la loi nous oblige à conserver.`],
      ['Témoins (cookies)', "Le portail utilise seulement les témoins nécessaires pour vous garder connecté et retenir quel client un administrateur consulte. Aucun témoin publicitaire ou de statistiques."],
      ['Questions et plaintes', `Écrivez à ${CONTACT}. Si notre réponse ne vous satisfait pas, vous pouvez vous adresser à la Commission d'accès à l'information du Québec.`],
    ],
  },
} as const;

export function PrivacyPolicy({ lang }: { lang: Lang }) {
  const t = T[lang];
  return (
    <main className="legal" lang={lang}>
      <div className="legal-top">
        <Link href="/sign-in" className="brand" style={{ textDecoration: 'none' }}><div className="mark" />FBN PORTAL</Link>
        <Link href={t.other[1]} className="mono">{t.other[0]}</Link>
      </div>
      <h1>{t.title}</h1>
      <p className="mono mute">{t.updated} {UPDATED}</p>
      <p className="lede">{t.intro}</p>
      {t.sections.map(([h, body], i) => (
        <section key={h} id={i === 7 ? (lang === 'en' ? 'delete' : 'suppression') : undefined}><h2>{h}</h2><p>{body}</p></section>
      ))}
    </main>
  );
}
