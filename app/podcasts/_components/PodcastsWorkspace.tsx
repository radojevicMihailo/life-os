"use client";

import { useId, useState, useTransition } from "react";
import { ExternalLink, Headphones, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

export function PodcastsWorkspace({ lists }: { lists: PodcastList[] }) {
  const [name, setName] = useState("");
  const mutation = usePodcastMutation();
  const inputId = useId();

  return <div className="space-y-6">
    <form onSubmit={(event) => {
      event.preventDefault();
      mutation.run(() => savePodcastList({ name }), () => setName(""));
    }} className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <label htmlFor={inputId} className="text-sm font-medium">Nova lista podkasta</label>
      <fieldset disabled={mutation.pending} className="flex flex-col gap-3 sm:flex-row">
        <Input id={inputId} value={name} onChange={(event) => setName(event.target.value)} placeholder="Na primer: Za šetnju" required maxLength={120} className="flex-1" />
        <Button type="submit" disabled={!name.trim()}><Plus aria-hidden />{mutation.pending ? "Čuvanje…" : "Napravi listu"}</Button>
      </fieldset>
      <MutationError message={mutation.error} />
    </form>

    {lists.length === 0 ? <div className="rounded-2xl border border-dashed border-border p-8 text-center">
      <Headphones aria-hidden className="mx-auto mb-3 size-8 text-muted-foreground" />
      <h2 className="font-semibold">Još nema lista</h2>
      <p className="mt-2 text-sm text-muted-foreground">Napravi prvu listu, pa dodaj linkove podkasta ili epizoda koje želiš da slušaš.</p>
    </div> : <div className="space-y-5">{lists.map((list) => <PodcastListCard key={list.id} list={list} />)}</div>}
  </div>;
}

function PodcastListCard({ list }: { list: PodcastList }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(list.name);
  const [adding, setAdding] = useState(false);
  const mutation = usePodcastMutation();

  return <section aria-label={list.name} className="min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      {renaming ? <form className="flex min-w-0 flex-1 flex-wrap gap-2" onSubmit={(event) => {
        event.preventDefault();
        mutation.run(() => savePodcastList({ id: list.id, name }), () => setRenaming(false));
      }}>
        <Input aria-label="Novi naziv liste" value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} disabled={mutation.pending} className="min-w-40 flex-1" />
        <Button type="submit" size="sm" disabled={mutation.pending || !name.trim()}>Sačuvaj</Button>
        <Button type="button" size="sm" variant="ghost" disabled={mutation.pending} onClick={() => setRenaming(false)}>Otkaži</Button>
      </form> : <div className="min-w-0">
        <h2 className="break-words text-lg font-semibold">{list.name}</h2>
        <p className="text-xs text-muted-foreground">Sačuvanih linkova: {list.links.length}</p>
      </div>}
      {!renaming ? <div className="flex flex-wrap gap-1">
        <Button type="button" size="sm" variant="ghost" disabled={mutation.pending} onClick={() => { setName(list.name); setRenaming(true); }}>Preimenuj</Button>
        <Button type="button" size="sm" variant="ghost" disabled={mutation.pending} onClick={() => {
          if (window.confirm(`Obriši listu „${list.name}“ i sve njene linkove (${list.links.length})?`)) mutation.run(() => deletePodcastList(list.id));
        }}>Obriši listu</Button>
      </div> : null}
    </div>
    <MutationError message={mutation.error} />

    {list.links.length ? <ul className="divide-y divide-border">{list.links.map((link) => <PodcastLinkRow key={link.id} link={link} />)}</ul> : <p className="py-3 text-sm text-muted-foreground">Ova lista je prazna. Dodaj prvi link za slušanje.</p>}

    {adding ? <PodcastLinkForm listId={list.id} onSaved={() => setAdding(false)} onCancel={() => setAdding(false)} /> : <Button type="button" variant="outline" size="sm" disabled={mutation.pending} onClick={() => setAdding(true)}><Plus aria-hidden />Dodaj link</Button>}
  </section>;
}

function PodcastLinkRow({ link }: { link: PodcastLink }) {
  const [editing, setEditing] = useState(false);
  const mutation = usePodcastMutation();

  return <li className="space-y-2 py-3">
    {editing ? <PodcastLinkForm listId={link.listId} link={link} onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} /> : <div className="flex flex-wrap items-center justify-between gap-3">
      <a href={link.url} target="_blank" rel="noopener noreferrer" className="group min-w-0 flex-1 rounded-md py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" aria-label={`${link.title} — otvori platformu u novom tabu`}>
        <span className="flex items-start gap-2 font-medium group-hover:text-primary"><span className="min-w-0 break-words">{link.title}</span><ExternalLink aria-hidden className="mt-1 size-4 shrink-0" /></span>
        <span className="mt-1 block break-all text-xs text-muted-foreground">{new URL(link.url).hostname}</span>
      </a>
      <div className="flex gap-1">
        <Button type="button" variant="ghost" size="sm" disabled={mutation.pending} onClick={() => setEditing(true)} aria-label={`Izmeni link: ${link.title}`}>Izmeni</Button>
        <Button type="button" variant="ghost" size="sm" disabled={mutation.pending} onClick={() => {
          if (window.confirm(`Obriši link „${link.title}“?`)) mutation.run(() => deletePodcastLink(link.id));
        }} aria-label={`Obriši link: ${link.title}`}>Obriši</Button>
      </div>
    </div>}
    <MutationError message={mutation.error} />
  </li>;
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
        <label htmlFor={`${inputId}-title`} className="text-sm font-medium">Naziv podkasta ili epizode</label>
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
