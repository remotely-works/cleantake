"use client";
import { usePathname, useRouter } from "next/navigation";

export function RepositorySelect({ label, value, options }: { label: string; value: string; options: { value: string; label: string }[] }) {
  const path = usePathname();
  const router = useRouter();
  return <form className="inline-form" action={path}>
    <select name="repo" aria-label={label} key={value} defaultValue={value}
      onChange={event => {
        const repo = event.currentTarget.value;
        router.push(repo ? `${path}?repo=${encodeURIComponent(repo)}` : path);
      }}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    <noscript><button>Apply</button></noscript>
  </form>;
}
