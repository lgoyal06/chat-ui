import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { correlationRef } from './correlation.interceptor';
import { AuthService } from './auth.service';
import { Example, IntentInfo, IntentReviewService, PAGE_SIZES, ReviewItem } from './intent-review.service';
import { problemText } from './reference-data.service';

/** Per-row edit state: chosen intent and (edited) example text. */
interface Draft { intent: string; text: string; }

/** A page of items as returned by the backend. */
interface Page<T> { items: T[]; total: number; }

/** Paging state of one panel. */
class Pager<T> {
  size = signal<number>(25);
  page = signal(0);
  total = signal(0);
  items = signal<T[]>([]);
  loading = signal(false);
  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.size())));
  from = computed(() => this.total() === 0 ? 0 : this.page() * this.size() + 1);
  to = computed(() => Math.min(this.total(), this.page() * this.size() + this.items().length));
}

/**
 * Admin screen "Assistant training", three panels:
 *  1. Questions the assistant understands: active examples, paged (read-only; table intent_example).
 *  2. Pending review: questions the agent almost understood (intent_review, NEW). Approve = tag with the right intent
 *     and add as an example (the only way to add one; all nodes reload). Reject = move to panel 3.
 *  3. Rejected: kept for reference (intent_review, REJECTED); approving them may come later.
 */
@Component({
  selector: 'app-intent-review',
  imports: [FormsModule, DatePipe, DecimalPipe, NgTemplateOutlet],
  templateUrl: './intent-review.html',
  styleUrls: ['./llm-settings.css', './admin-pages.css', './intent-review.css']
})
export class IntentReview implements OnInit {
  private api = inject(IntentReviewService);
  private auth = inject(AuthService);

  readonly pageSizes = PAGE_SIZES;
  intents = signal<IntentInfo[]>([]);
  /** intent code -> business name, from the intent master table. */
  private names = computed(() => new Map(this.intents().map(i => [i.code, i.name])));
  examples = new Pager<Example>();
  pending = new Pager<ReviewItem>();
  rejected = new Pager<ReviewItem>();
  drafts: Record<number, Draft> = {};
  busyId = signal<number | null>(null);
  error = signal<string | null>(null);
  notice = signal<string | null>(null);

  ngOnInit(): void {
    this.api.intents().subscribe({ next: i => this.intents.set(i), error: e => this.fail(e) });
    this.loadExamples();
    this.loadPending();
    this.loadRejected();
  }

  loadExamples(): void {
    this.fetch(this.examples, (p, s) => this.api.examples(p, s));
  }

  loadPending(): void {
    this.fetch(this.pending, (p, s) => this.api.pending(p, s), items => {
      this.drafts = {};
      for (const it of items) this.drafts[it.id] = { intent: it.topIntent, text: it.questionText };
    });
  }

  loadRejected(): void {
    this.fetch(this.rejected, (p, s) => this.api.rejected(p, s));
  }

  setSize(pager: Pager<unknown>, size: number, reload: () => void): void {
    pager.size.set(Number(size));
    pager.page.set(0);
    reload();
  }

  go(pager: Pager<unknown>, page: number, reload: () => void): void {
    if (page < 0 || page >= pager.pages()) return;
    pager.page.set(page);
    reload();
  }

  approve(item: ReviewItem): void {
    const d = this.drafts[item.id];
    if (!d || d.text.trim().length < 3) { this.error.set('Example text must be at least 3 characters.'); return; }
    this.busyId.set(item.id);
    this.api.addExample(item.id, d.intent, d.text.trim(), this.reviewer()).subscribe({
      next: r => {
        this.notice.set(`Approved as "${this.label(d.intent)}". ` + (r.reloadPublished
          ? `Routing reloaded on ${r.nodesNotified} node(s).`
          : 'Redis unavailable: this node reloaded; other nodes update when Redis is back.'));
        this.afterReview(item.id);
        this.loadExamples();
      },
      error: e => { this.fail(e); this.busyId.set(null); }
    });
  }

  reject(item: ReviewItem): void {
    this.busyId.set(item.id);
    this.api.reject(item.id, this.reviewer()).subscribe({
      next: () => { this.notice.set('Rejected.'); this.afterReview(item.id); this.loadRejected(); },
      error: e => { this.fail(e); this.busyId.set(null); }
    });
  }

  label(intent: string | null): string {
    return intent ? (this.names().get(intent) ?? intent) : '–';
  }

  hasMaskedDigits(text: string): boolean {
    return text.includes('#');
  }

  /** The reviewed question leaves the pending panel; refill the page when it empties. */
  private afterReview(id: number): void {
    this.pending.items.update(list => list.filter(i => i.id !== id));
    this.pending.total.update(t => Math.max(0, t - 1));
    this.busyId.set(null);
    if (this.pending.items().length === 0 && this.pending.total() > 0) this.loadPending();
  }

  private fetch<T>(pager: Pager<T>, call: (page: number, size: number) => Observable<Page<T>>,
                   onItems?: (items: T[]) => void): void {
    pager.loading.set(true);
    call(pager.page(), pager.size()).subscribe({
      next: p => {
        if (p.items.length === 0 && p.total > 0 && pager.page() > 0) {   // page emptied meanwhile: step back
          pager.page.set(Math.max(0, Math.ceil(p.total / pager.size()) - 1));
          this.fetch(pager, call, onItems);
          return;
        }
        onItems?.(p.items);
        pager.items.set(p.items);
        pager.total.set(p.total);
        pager.loading.set(false);
      },
      error: e => { this.fail(e); pager.loading.set(false); }
    });
  }

  private reviewer(): string {
    return this.auth.user()?.username ?? 'unknown';
  }

  private fail(e: HttpErrorResponse): void {
    this.error.set(problemText(e) + correlationRef(e));
  }
}
