"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, GitBranch } from "lucide-react";
import { unified } from "unified";
import remarkParse from "remark-parse";
import type { Root, RootContent } from "mdast";
import { articleAuthors, type NewsArticle, type NewspaperEdition } from "@/domain/newspaper";
import { Markdown } from "@/components/ui/markdown";
import { CountBadge } from "@/components/ui/count-badge";
import { journalDateLabels } from "@/lib/journal-date-labels";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import styles from "./newspaper.module.css";

const briefsPerPage = 5;
const editionDate = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "2-digit", timeZone: "UTC" });
const formatEditionDate = (value: string) => editionDate.format(new Date(`${value}T00:00:00Z`));
const parser = unified().use(remarkParse);
function preview(body: string) {
  const tree = parser.parse(body) as Root;
  function text(node: RootContent): string {
    if (node.type === "text" || node.type === "inlineCode") return node.value;
    if (node.type === "code" || node.type === "image" || node.type === "html") return "";
    return "children" in node ? node.children.map(child => text(child as RootContent)).join(node.type === "paragraph" || node.type === "link" || node.type === "strong" || node.type === "emphasis" ? "" : " ") : "";
  }
  return tree.children.filter(node => node.type !== "heading").map(text).join(" ").replace(/\s+/g, " ").trim();
}
function Story({ article, edition, lead = false }: { article: NewsArticle; edition: NewspaperEdition; lead?: boolean }) {
  const authors = articleAuthors(article, edition.commits);
  const byline = authors.length ? `Likely ${authors.length === 1 ? "author" : "authors"}: ${authors.join(", ")}` : "Author not recorded";
  const brief = article.prominence === "minor";
  return <article className={styles.article} data-lead={lead} data-prominence={article.prominence}>
    <Dialog>
      <DialogTrigger asChild><Button variant="news-story" size={brief ? "story-brief" : "story"} weight="normal" aria-label={`Read story: ${article.headline}`}>
        {!brief && <span className={styles.articleMeta}><span>{article.category}</span><ArrowUpRight aria-hidden="true" /></span>}
        <span className={styles.headline}>{article.headline}</span>
        {!brief && <span className={styles.preview}>{preview(article.body) || "Open this story to read the full details."}</span>}
        {!brief && <span className={styles.byline}>{byline}</span>}
      </Button></DialogTrigger>
      <DialogContent size="large"><DialogHeader><DialogTitle variant="detail">{article.headline}</DialogTitle><DialogDescription>{article.category} · {edition.branch} · {edition.startDate} to {edition.endDate}</DialogDescription></DialogHeader>
        <p className={styles.readerByline}>{byline}{authors.length > 0 && <span>Based on source commit authors.</span>}</p>
        <Markdown>{article.body}</Markdown>
        <details className={styles.sources}><summary>Source commits ({article.commits.length})</summary><ul>{article.commits.map(id => { const commit = edition.commits.find(c => c.id === id); return <li key={id}><code>{id.slice(0, 10)}</code> {commit?.subject}<br /><small>{commit?.author || "Author not recorded"} · {commit?.timestamp}</small></li>; })}</ul></details>
      </DialogContent>
    </Dialog>
  </article>;
}
function BriefNavigation({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  return <nav className={styles.pagination} aria-label="Minor story pages">
    <Button variant="ghost-muted" size="icon-xs" disabled={page === 0} onClick={() => onChange(page - 1)} aria-label="Previous minor stories"><ArrowLeft /></Button>
    <span aria-live="polite" aria-atomic="true">Briefs {page + 1} of {pages}</span>
    <Button variant="ghost-muted" size="icon-xs" disabled={page + 1 >= pages} onClick={() => onChange(page + 1)} aria-label="Next minor stories"><ArrowRight /></Button>
  </nav>;
}
function EditionBadges({ edition }: { edition: NewspaperEdition }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setNow(new Date());
    const initial = setTimeout(update, 0);
    const timer = setInterval(update, 60_000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, []);
  if (!now) return null;
  const labels = journalDateLabels(edition.startDate, edition.endDate, edition.timezone, now);
  return <div className={styles.dateBadges} role="group" aria-label="Edition details">
    <span title="Date range duration"><CountBadge count={labels.range} /></span>
    <span title="Time since the date range ended"><CountBadge count={labels.age} /></span>
    <span className="min-w-0 max-w-full" title={`Branch: ${edition.branch}`}><CountBadge count={edition.branch} icon={<GitBranch aria-hidden="true" />} /></span>
  </div>;
}
export function Newspaper({ edition, workspaceName, headerActions }: { edition: NewspaperEdition | null; workspaceName: string; headerActions?: ReactNode }) {
  return <section className={styles.paper} aria-label="Latest newspaper edition">
    <header className={styles.masthead}>
      <div className={styles.identity}><div className={styles.journalHeading}><span className={styles.kicker}>Dev Journal</span>{edition && <EditionBadges edition={edition} />}</div><h2>{workspaceName}</h2></div>
      <div className={styles.editionControls}>
      {edition && <div className={styles.edition}>
        <p className={styles.dates}>{formatEditionDate(edition.startDate)} - {formatEditionDate(edition.endDate)}</p>
        <TooltipProvider><Tooltip><TooltipTrigger asChild>
          <span tabIndex={0} className={styles.branchInfo}>{edition.branch} · {edition.timezone}</span>
        </TooltipTrigger><TooltipContent>Generated {new Date(edition.generatedAt).toLocaleString("en-GB", { timeZone: edition.timezone })} ({edition.timezone})</TooltipContent></Tooltip></TooltipProvider>
      </div>}
      {headerActions && <div className={styles.headerActions}>{headerActions}</div>}
      </div>
    </header>
    {edition ? <NewspaperSections key={`${edition.generatedAt}:${edition.head}`} edition={edition} /> : <p className={styles.empty}>Generate an edition to read recent workspace changes.</p>}
  </section>;
}
function NewspaperSections({ edition }: { edition: NewspaperEdition }) {
  const [page, setPage] = useState(0);
  const major = edition.articles.filter(article => article.prominence === "major");
  const minor = edition.articles.filter(article => article.prominence === "minor");
  const pages = Math.max(1, Math.ceil(minor.length / briefsPerPage));
  const briefs = minor.slice(page * briefsPerPage, (page + 1) * briefsPerPage);
  return <>
    {!edition.articles.length && <p className={styles.empty}>No changes were found for these dates.</p>}
    {edition.articles.length > 0 && <div className={styles.sectionBar}><h3>This edition</h3><span>{edition.articles.length} stories</span></div>}
    <div className={styles.contentGrid} data-count={major.length + (minor.length ? 1 : 0)} data-has-major={major.length > 0}>
    {major.length > 0 && <section aria-label="Major stories" className={styles.major}>
      <div className={styles.grid} data-layout="major" data-count={major.length}>{major.map((article, index) => <Story key={index} article={article} edition={edition} lead={index === 0} />)}</div>
    </section>}
    {minor.length > 0 && <section aria-label="Fixes and updates" className={styles.briefs}>
      <div className={styles.briefHeader}><h3 className={styles.articleMeta}>Fixes &amp; updates</h3><span>{minor.length} changes</span></div>
      <div className={styles.briefList} data-paginated={pages > 1}>{briefs.map((article, index) => <Story key={page * briefsPerPage + index} article={article} edition={edition} />)}</div>
      {pages > 1 && <BriefNavigation page={page} pages={pages} onChange={setPage} />}
    </section>}
    </div>
  </>;
}
