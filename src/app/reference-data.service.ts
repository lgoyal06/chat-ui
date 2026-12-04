import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

/**
 * A refund rule (table refund_rule). Time band: noShow=false and minMinutesBefore set; no-show rule: noShow=true.
 * ruleCode and the audit fields are filled by the server; the client sends updatedBy (the user name).
 */
export interface RefundRule {
  id: number | null;
  ruleCode: string | null;
  ruleName: string;
  minMinutesBefore: number | null;
  refundPercent: number;
  noShow: boolean;
  displayOrder: number;
  active: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PolicyView { version: string; policyText: string; }

/**
 * Admin CRUD for refund rules. (Intent examples are added only by approving questions in Intent review.)
 * Every change is saved in MySQL, copied to Redis and published;
 * every backend node then reloads it into memory.
 */
@Injectable({ providedIn: 'root' })
export class ReferenceDataService {
  private http = inject(HttpClient);
  private rules = `${environment.apiBaseUrl}/refund-rules`;

  listRules(): Observable<RefundRule[]> { return this.http.get<RefundRule[]>(this.rules); }
  policy(): Observable<PolicyView> { return this.http.get<PolicyView>(`${this.rules}/policy`); }
  createRule(r: RefundRule): Observable<RefundRule> { return this.http.post<RefundRule>(this.rules, r); }
  updateRule(id: number, r: RefundRule): Observable<RefundRule> { return this.http.put<RefundRule>(`${this.rules}/${id}`, r); }
  deleteRule(id: number, deletedBy: string | null): Observable<void> {
    return this.http.delete<void>(`${this.rules}/${id}`, { params: deletedBy ? { deletedBy } : {} });
  }

}

/** RFC 7807 detail from a backend error, plus the correlation reference. */
export function problemText(e: { status: number; error: unknown }): string {
  let detail = '';
  try {
    const pd = typeof e.error === 'string' ? JSON.parse(e.error) : e.error as { detail?: string; title?: string };
    detail = pd?.detail ?? pd?.title ?? '';
  } catch { /* not JSON */ }
  return detail || (e.status === 0 ? 'Cannot reach the server.' : `Request failed (${e.status}).`);
}
