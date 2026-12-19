import type { Metadata } from 'next';
import { PrivacyPolicy } from '@/components/PrivacyPolicy';
export const metadata: Metadata = { title: 'Privacy policy · FBN Portal' };
export default function Page() { return <PrivacyPolicy lang="en" />; }
