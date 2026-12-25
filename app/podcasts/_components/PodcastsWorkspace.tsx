"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft, Brain, ChevronRight, Ellipsis, Globe2, Headphones, Heart, Lightbulb,
  ListMusic, Moon, Music2, Pencil, Plus, RotateCcw, Search, Shield, Smile, Sunrise,
  Timer, Trash2, TrendingUp, Trophy, Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { groupPodcastLinks, type PodcastGroup } from "@/lib/podcasts/groups";
import type { PodcastLink, PodcastList } from "@/lib/podcasts/types";
import { deletePodcastLink, deletePodcastList, savePodcastLink, savePodcastList } from "../_actions/podcasts";

function usePodcastMutation() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, onSuccess?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) onSuccess?.();
        else setError(result.error);
      } catch {
        setError("Veza nije uspela. Uneti podaci su ostali u formi; pokušaj ponovo.");
      }
    });
  }
  return { pending, error, run };
}

function MutationError({ message }: { message: string | null }) {
  return message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null;
}

function normalize(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "dj");
}

const covers = [
  [/jutro|jutarnj/, Sunrise, "text-chart-3"],
  [/vece|noc/, Moon, "text-chart-4"],
  [/mentalna|ucenje/, Brain, "text-chart-2"],
  [/zivot|snaga/, Shield, "text-chart-5"],
  [/bogati|novac|finans/, TrendingUp, "text-chart-2"],
  [/odnosi|ljubav/, Heart, "text-chart-1"],
  [/sampion|sport/, Trophy, "text-chart-3"],
  [/odmor|humor/, Smile, "text-chart-4"],
  [/vidik|svet/, Globe2, "text-chart-2"],
  [/reset/, RotateCcw, "text-chart-5"],
  [/motivacij|ne radi/, Zap, "text-chart-1"],
  [/idej|biznis/, Lightbulb, "text-chart-3"],
  [/minut/, Timer, "text-chart-4"],
] as const;

function linkCountLabel(count: number) {
  return count % 10 === 1 && count % 100 !== 11 ? `${count} link` : `${count} linkova`;
}

type ListSummary = Pick<PodcastList, "id" | "name"> & { linkCount: number };

export function PodcastsWorkspace({ lists }: { lists: ListSummary[] }) {
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const mutation = usePodcastMutation();
  const inputId = useId();
  const search = normalize(query.trim());
  const filtered = lists.filter(list => normalize(list.name).includes(search));

  return <div className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Podkasti</h1>
      {lists.length > 0 && <Button size="sm" onClick={() => setCreating(!creating)} aria-expanded={creating}>
        <Plus aria-hidden />Nova lista
      </Button>}
    </header>

    {(creating || !lists.length) && <form onSubmit={(event) => {
      event.preventDefault();
      mutation.run(() => savePodcastList({ name }));
    }} className="space-y-3 rounded-2xl border bg-card p-4">
      <label htmlFor={inputId} className="text-sm font-medium">Nova lista podkasta</label>
      <fieldset disabled={mutation.pending} className="flex flex-wrap gap-2">
        <Input id={inputId} value={name} onChange={(event) => setName(event.target.value)} placeholder="Na primer: Za šetnju" required maxLength={120} className="min-w-40 flex-1" />
        <Button type="submit" disabled={!name.trim()}>{mutation.pending ? "Čuvanje…" : "Napravi listu"}</Button>
        {!!lists.length && <Button type="button" variant="ghost" onClick={() => setCreating(false)}>Otkaži</Button>}
      </fieldset>
      <MutationError message={mutation.error} />
    </form>}

    {!lists.length ? <div className="rounded-2xl border border-dashed p-8 text-center">
      <Headphones aria-hidden className="mx-auto mb-3 size-8 text-muted-foreground" />
      <h2 className="font-semibold">Još nema lista</h2>
      <p className="mt-2 text-sm text-muted-foreground">Napravi prvu listu, pa dodaj linkove za slušanje.</p>
    </div> : <>
      <div className="relative max-w-md">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" aria-label="Pretraži liste" placeholder="Pretraži liste" value={query} onChange={event => setQuery(event.target.value)} className="pl-9" />
      </div>
      <ul aria-label="Liste podkasta" className="grid gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3 2xl:grid-cols-4">
        {filtered.map(list => {
          const name = normalize(list.name);
          const cover = covers.find(([pattern]) => pattern.test(name));
          const Icon = cover?.[1] ?? ListMusic;
          return <li key={list.id} className="min-w-0">
            <Link href={`/podcasts?lista=${list.id}`} prefetch={false}
              className="group flex h-full items-center gap-3 rounded-xl border border-border/65 bg-card px-3 py-2 transition hover:border-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring sm:min-h-22 sm:p-4">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl bg-current/10 sm:size-12 ${cover?.[2] ?? "text-primary"}`}>
                <Icon aria-hidden className="size-5 sm:size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-snug font-semibold wrap-anywhere sm:text-base">{list.name}</span>
                <span className="block text-xs text-muted-foreground">{linkCountLabel(list.linkCount)}</span>
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
            </Link>
          </li>;
        })}
      </ul>
      {!filtered.length && <p role="status" className="text-sm text-muted-foreground">Nema lista za tu pretragu.</p>}
    </>}
  </div>;
}

function Actions({ title, pending, onEdit, onDelete }: {
  title?: string;
  pending: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button type="button" variant="ghost" size="icon" disabled={pending} aria-label={title ? `Opcije linka: ${title}` : "Opcije liste"}>
        <Ellipsis aria-hidden />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-44">
      <DropdownMenuItem onSelect={onEdit}><Pencil aria-hidden />{title ? "Izmeni link" : "Preimenuj"}</DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 aria-hidden />{title ? "Obriši link" : "Obriši listu"}</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function PodcastListView({ list }: { list: PodcastList }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(list.name);
  const [adding, setAdding] = useState(false);
  const mutation = usePodcastMutation();
  const groups = groupPodcastLinks(list.links);

  return <section aria-label={list.name} className="min-w-0 space-y-3">
    <div className="sticky top-14 z-10 flex items-center gap-1 border-b bg-background py-2 md:top-0">
      <Button variant="ghost" size="sm" asChild className="-ml-2 mr-auto">
        <Link href="/podcasts" prefetch={false}><ArrowLeft aria-hidden />Sve liste</Link>
      </Button>
      <Button type="button" size="sm" onClick={() => { setAdding(!adding); if (!adding) window.scrollTo(0, 0); }} aria-expanded={adding}><Plus aria-hidden />Dodaj link</Button>
      <Actions pending={mutation.pending} onEdit={() => { setName(list.name); setRenaming(true); window.scrollTo(0, 0); }} onDelete={() => {
        if (window.confirm(`Obriši listu „${list.name}“ i sve njene linkove (${list.links.length})?`)) mutation.run(() => deletePodcastList(list.id));
      }} />
    </div>
    {renaming ? <form className="flex min-w-0 flex-wrap gap-2" onSubmit={(event) => {
      event.preventDefault();
      mutation.run(() => savePodcastList({ id: list.id, name }), () => setRenaming(false));
    }}>
      <Input aria-label="Novi naziv liste" value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} disabled={mutation.pending} className="min-w-40 flex-1" />
      <Button type="submit" size="sm" disabled={mutation.pending || !name.trim()}>Sačuvaj</Button>
      <Button type="button" size="sm" variant="ghost" disabled={mutation.pending} onClick={() => setRenaming(false)}>Otkaži</Button>
    </form> : <h1 className="font-heading text-2xl font-semibold tracking-tight wrap-anywhere">{list.name}</h1>}
    <MutationError message={mutation.error} />
    {adding && <PodcastLinkForm listId={list.id} onSaved={() => setAdding(false)} onCancel={() => setAdding(false)} />}

    {groups.length ? <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {groups.map(group => <li key={group.items[0].link.id} className="flex min-w-0 flex-col rounded-xl border border-border/65 bg-card px-3 py-1 sm:px-4">
        {group.topic && <h2 className="flex items-baseline gap-2 border-b border-border/50 py-2 text-sm font-semibold wrap-anywhere">
          <span className="shrink-0 text-xs font-bold whitespace-nowrap text-primary tabular-nums">{group.number}</span>{group.topic}
        </h2>}
        {group.items.map(item => <PodcastLinkRow key={item.link.id} item={item} />)}
      </li>)}
    </ul> : <p className="py-3 text-sm text-muted-foreground">Ova lista je prazna. Dodaj prvi link za slušanje.</p>}
  </section>;
}

function PodcastLinkRow({ item }: { item: PodcastGroup["items"][number] }) {
  const { link, title, duration } = item;
  const [editing, setEditing] = useState(false);
  const mutation = usePodcastMutation();
  const Icon = item.song ? Music2 : Headphones;

  return <div className={item.song ? "mt-auto py-1" : "py-1"}>
    {editing ? <PodcastLinkForm listId={link.listId} link={link} onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} /> :
      <div className="flex items-center">
        <a href={link.url} target="_blank" rel="noopener noreferrer" aria-label={`${link.title} — otvori platformu u novom tabu`}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg py-1 hover:bg-secondary hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
          <Icon aria-hidden className={`size-4 shrink-0 ${item.song ? "text-chart-2" : "text-primary"}`} />
          <span className="min-w-0 flex-1 text-sm leading-snug wrap-anywhere">
            {title}
            {!duration && <span className="block text-xs text-muted-foreground">{new URL(link.url).hostname}</span>}
          </span>
          {duration && <span className="text-xs text-muted-foreground tabular-nums">{duration}</span>}
        </a>
        <Actions title={link.title} pending={mutation.pending} onEdit={() => setEditing(true)} onDelete={() => {
          if (window.confirm(`Obriši link „${link.title}“?`)) mutation.run(() => deletePodcastLink(link.id));
        }} />
      </div>}
    <MutationError message={mutation.error} />
  </div>;
}

function PodcastLinkForm({ listId, link, onSaved, onCancel }: {
  listId: string;
  link?: PodcastLink;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(link?.title ?? "");
  const [url, setUrl] = useState(link?.url ?? "");
  const mutation = usePodcastMutation();
  const inputId = useId();

  return <form className="space-y-3 rounded-xl border border-border bg-background/50 p-3" onSubmit={(event) => {
    event.preventDefault();
    mutation.run(() => savePodcastLink({ id: link?.id, listId, title, url }), onSaved);
  }}>
    <fieldset disabled={mutation.pending} className="space-y-3">
      <div className="space-y-1.5">
        <label htmlFor={`${inputId}-title`} className="text-sm font-medium">Naziv podkasta, epizode ili pesme</label>
        <Input id={`${inputId}-title`} value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={500} placeholder="Šta želiš da slušaš?" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${inputId}-url`} className="text-sm font-medium">Link do platforme</label>
        <Input id={`${inputId}-url`} type="url" value={url} onChange={(event) => setUrl(event.target.value)} required maxLength={4096} placeholder="https://…" aria-describedby={`${inputId}-hint`} />
        <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">Nalepi link sa Spotify, YouTube, Apple Podcasts ili druge platforme.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={!title.trim() || !url.trim()}>{mutation.pending ? "Čuvanje…" : link ? "Sačuvaj izmene" : "Sačuvaj link"}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Otkaži</Button>
      </div>
    </fieldset>
    <MutationError message={mutation.error} />
  </form>;
}
