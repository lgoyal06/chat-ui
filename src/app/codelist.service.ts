import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../environments/environment';

/** One dropdown option from GET /api/codelists. */
export interface CodeItem {
  code: string;
  label: string;
  parentCode: string | null;
  sortOrder: number;
}

export type CodeLists = Record<string, CodeItem[]>;

/** Reference data (code lists) for dropdowns. Responses are cached for the browser session. */
@Injectable({ providedIn: 'root' })
export class CodeListService {
  private http = inject(HttpClient);
  private cache = new Map<string, Observable<CodeLists>>();

  /** Load several code lists in one call, e.g. load('LLM_PROVIDER', 'LLM_MODEL'). */
  load(...types: string[]): Observable<CodeLists> {
    const key = [...types].sort().join(',');
    if (!this.cache.has(key)) {
      const params = new HttpParams().set('types', types.join(','));
      this.cache.set(key, this.http.get<CodeLists>(`${environment.apiBaseUrl}/codelists`, { params }).pipe(shareReplay(1)));
    }
    return this.cache.get(key)!;
  }

  /** Children of a parent code, e.g. models of a provider. */
  static childrenOf(items: CodeItem[] | undefined, parentCode: string | null): CodeItem[] {
    return (items ?? []).filter(i => i.parentCode === parentCode);
  }

  static labelOf(items: CodeItem[] | undefined, code: string | null): string {
    return (items ?? []).find(i => i.code === code)?.label ?? code ?? '';
  }
}
