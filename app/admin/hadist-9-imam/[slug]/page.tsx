import { redirect } from 'next/navigation';

const SLUG_ALIASES: Record<string, string> = {
  'shahih-bukhari': 'bukhari',
  'shahih-muslim': 'muslim',
  'sunan-abu-daud': 'abu-daud',
  'sunan-abu-dawud': 'abu-daud',
  'sunan-tirmidzi': 'tirmidzi',
  'sunan-at-tirmidzi': 'tirmidzi',
  'sunan-nasai': 'nasai',
  'sunan-an-nasai': 'nasai',
  'sunan-ibnu-majah': 'ibnu-majah',
  'musnad-ahmad': 'ahmad',
  'muwatha-malik': 'malik',
  'muwaththa-malik': 'malik',
  'al-muwaththa-imam-malik': 'malik',
  'sunan-darimi': 'darimi',
  'sunan-ad-darimi': 'darimi',
};

export default async function AdminHadist9ImamDetailRedirectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug || '').toLowerCase().trim();
  const resolved = SLUG_ALIASES[decoded] || decoded;
  redirect(`/admin/hadist/kitab/${encodeURIComponent(resolved)}`);
}
