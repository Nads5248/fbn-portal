import type { Metadata } from 'next';
import { PrivacyPolicy } from '@/components/PrivacyPolicy';
export const metadata: Metadata = { title: 'Politique de confidentialité · FBN Portal' };
export default function Page() { return <PrivacyPolicy lang="fr" />; }
