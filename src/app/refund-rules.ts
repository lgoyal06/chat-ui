import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { correlationRef } from './correlation.interceptor';
import { PolicyView, ReferenceDataService, RefundRule, problemText } from './reference-data.service';
import { AuthService } from './auth.service';
import { DatePipe } from '@angular/common';

const EMPTY: RefundRule = {
  id: null, ruleCode: null, ruleName: '', minMinutesBefore: 0, refundPercent: 0, noShow: false, displayOrder: 0, active: true,
  createdBy: null, updatedBy: null, createdAt: null, updatedAt: null
};

/**
 * Admin page: refund rules (bands in minutes before departure + an optional no-show rule).
 * The backend rejects changes that leave a gap (an active band must start at 0 minutes) and,
 * after saving, all nodes reload the rules from Redis.
 */
@Component({
  selector: 'app-refund-rules',
  imports: [FormsModule, DatePipe],
  templateUrl: './refund-rules.html',
  styleUrls: ['./llm-settings.css', './admin-pages.css']
})
export class RefundRules implements OnInit {
  private api = inject(ReferenceDataService);
  private auth = inject(AuthService);

  rules = signal<RefundRule[]>([]);
  policy = signal<PolicyView | null>(null);
  form: RefundRule = { ...EMPTY };
  /** Minutes entered as hours + minutes for readability. */
  hours = 0;
  minutes = 0;
  editing = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);
  notice = signal<string | null>(null);

  /** Active time bands from the highest down, as the rule engine checks them. */
  bands = computed(() => this.rules().filter(r => r.active && !r.noShow)
    .sort((a, b) => (b.minMinutesBefore ?? 0) - (a.minMinutesBefore ?? 0)));

  ngOnInit(): void { this.load(); }

  load(): void {
    this.api.listRules().subscribe({ next: r => this.rules.set(r), error: e => this.fail(e) });
    this.api.policy().subscribe({ next: p => this.policy.set(p), error: e => this.fail(e) });
  }

  edit(r: RefundRule): void {
    this.form = { ...r };
    const m = r.minMinutesBefore ?? 0;
    this.hours = Math.floor(m / 60);
    this.minutes = m % 60;
    this.editing.set(true);
    this.error.set(null);
  }

  reset(): void {
    this.form = { ...EMPTY, displayOrder: (this.rules().at(-1)?.displayOrder ?? 0) + 1 };
    this.hours = 0;
    this.minutes = 0;
    this.editing.set(false);
  }

  save(): void {
    const body: RefundRule = {
      ...this.form,
      ruleName: this.form.ruleName.trim(),
      updatedBy: this.user(),
      minMinutesBefore: this.form.noShow ? null : (Number(this.hours) || 0) * 60 + (Number(this.minutes) || 0)
    };
    this.saving.set(true);
    const call = this.form.id == null ? this.api.createRule(body) : this.api.updateRule(this.form.id, body);
    call.subscribe({
      next: saved => this.done(`Saved "${saved.ruleName}". All servers reloaded the policy.`),
      error: e => { this.fail(e); this.saving.set(false); }
    });
  }

  toggleActive(r: RefundRule): void {
    this.api.updateRule(r.id!, { ...r, active: !r.active, updatedBy: this.user() }).subscribe({
      next: () => this.done(`"${r.ruleName}" ${r.active ? 'deactivated' : 'activated'}.`),
      error: e => this.fail(e)
    });
  }

  remove(r: RefundRule): void {
    if (!confirm(`Delete "${r.ruleName}"? This cannot be undone.`)) return;
    this.api.deleteRule(r.id!, this.user()).subscribe({ next: () => this.done(`Deleted "${r.ruleName}".`), error: e => this.fail(e) });
  }

  private user(): string | null {
    return this.auth.user()?.username ?? null;
  }

  /** 1441 -> "24 h 1 min", 360 -> "6 h", 0 -> "0 min". */
  duration(m: number | null): string {
    if (m == null) return '–';
    const h = Math.floor(m / 60), min = m % 60;
    return h === 0 ? `${min} min` : min === 0 ? `${h} h` : `${h} h ${min} min`;
  }

  private done(msg: string): void {
    this.notice.set(msg);
    this.error.set(null);
    this.saving.set(false);
    this.reset();
    this.load();
  }

  private fail(e: HttpErrorResponse): void {
    this.notice.set(null);
    this.error.set(problemText(e) + correlationRef(e));
  }
}
