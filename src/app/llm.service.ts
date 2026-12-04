import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../environments/environment';

/** A model from the master table llm_model and what it accepts (read-only). */
export interface ModelInfo {
  id: number;
  providerId: number;
  providerCode: string;
  modelCode: string;
  modelName: string;
  displayOrder: number;
  maxTokensParam: string;
  defaultMaxTokens: number;
  maxTokensLimit: number | null;
  temperatureAllowed: boolean;
  temperatureMin: number | null;
  temperatureMax: number | null;
  topPAllowed: boolean;
  topKAllowed: boolean;
  stopWordsAllowed: boolean;
  penaltyAllowed: boolean;
  thinkingAllowed: boolean;
  thinkingBudgetMax: number | null;
  reasoningEffortAllowed: boolean;
}

/** A provider from the master table llm_provider with its enabled models (read-only). */
export interface ProviderInfo {
  id: number;
  providerCode: string;
  providerName: string;
  models: ModelInfo[];
}

/** A saved configuration (table llm_config, the only table the admin edits). */
export interface LlmConfig {
  id: number;
  configName: string;
  description: string | null;
  providerId: number;
  providerCode: string;
  providerName: string;
  modelId: number;
  modelCode: string;
  modelName: string;
  maxTokens: number | null;
  temperature: number | null;
  topP: number | null;
  topK: number | null;
  stopWords: string | null;
  presencePenalty: number | null;
  frequencyPenalty: number | null;
  thinkingOn: boolean;
  thinkingBudget: number | null;
  reasoningEffort: 'low' | 'medium' | 'high' | null;
  active: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Body of create / update. Empty optional values are not sent to the provider (model default). */
export interface LlmConfigRequest {
  configName: string;
  description: string | null;
  providerId: number;
  modelId: number;
  maxTokens: number | null;
  temperature: number | null;
  topP: number | null;
  topK: number | null;
  stopWords: string | null;
  presencePenalty: number | null;
  frequencyPenalty: number | null;
  thinkingOn: boolean;
  thinkingBudget: number | null;
  reasoningEffort: string | null;
  updatedBy: string | null;
}

/** Talks to LLMConfigController (/api/llm/**) on the Spring Boot backend. */
@Injectable({ providedIn: 'root' })
export class LlmService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/llm`;

  /** Currently active configuration, shared across components. */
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

  activate(id: number, updatedBy: string | null): Observable<LlmConfig> {
    const params: Record<string, string> = updatedBy ? { updatedBy } : {};
    return this.http.put<LlmConfig>(`${this.base}/configs/${id}/activate`, {}, { params }).pipe(
      tap(c => this.active.set(c))
    );
  }
}
