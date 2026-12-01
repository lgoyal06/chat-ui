import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../environments/environment';

export type Provider = 'ANTHROPIC' | 'OPENAI';

/** A selectable model and its request rules (table llm_model, read live by the backend). */
export interface ModelInfo {
  provider: Provider;
  code: string;
  label: string;
  sortOrder: number;
  supportsTemperature: boolean;
  minTemperature: number | null;
  maxTemperature: number | null;
  /** 'max_tokens' or 'max_completion_tokens' – decided by the backend, shown for information. */
  tokenParam: string;
  defaultMaxTokens: number;
  maxTokensLimit: number | null;
}

/** Provider (from the LLM_PROVIDER code list) with its active models (GET /api/llm/providers). */
export interface ProviderInfo {
  provider: Provider;
  label: string;
  models: ModelInfo[];
}

export interface LlmConfig {
  id: number;
  provider: Provider;
  modelName: string;
  temperature: number | null;
  maxTokens: number | null;
  active: boolean;
}

export type LlmConfigRequest = Omit<LlmConfig, 'id' | 'active'>;

/** Talks to LlmConfigController (/api/llm/**) on the Spring Boot backend. */
@Injectable({ providedIn: 'root' })
export class LlmService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/llm`;

  /** Currently active config (shown in the sidebar), shared across components. */
  active = signal<LlmConfig | null>(null);

  providers(): Observable<ProviderInfo[]> {
    return this.http.get<ProviderInfo[]>(`${this.base}/providers`);
  }

  list(): Observable<LlmConfig[]> {
    return this.http.get<LlmConfig[]>(`${this.base}/configs`).pipe(
      tap(list => this.active.set(list.find(c => c.active) ?? null))
    );
  }

  create(req: LlmConfigRequest): Observable<LlmConfig> {
    return this.http.post<LlmConfig>(`${this.base}/configs`, req);
  }

  update(id: number, req: LlmConfigRequest): Observable<LlmConfig> {
    return this.http.put<LlmConfig>(`${this.base}/configs/${id}`, req);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/configs/${id}`);
  }

  activate(id: number): Observable<LlmConfig> {
    return this.http.put<LlmConfig>(`${this.base}/configs/${id}/activate`, {}).pipe(
      tap(c => this.active.set(c))
    );
  }
}
