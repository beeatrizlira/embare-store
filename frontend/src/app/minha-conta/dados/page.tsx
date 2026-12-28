import type { Metadata } from 'next';
import { requireAccount } from '../account-session';
import ProfileForm from './ProfileForm';

export const metadata: Metadata = { title: 'Meus dados — Embare Pearls' };

export default async function ProfilePage() {
  const { profile } = await requireAccount('/minha-conta/dados');

  return (
    <>
      <h1>Meus dados</h1>
      <ProfileForm profile={profile} />
    </>
  );
}
