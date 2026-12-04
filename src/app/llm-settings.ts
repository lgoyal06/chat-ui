import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { correlationRef } from './correlation.interceptor';
import { AuthService } from './auth.service';
import { LlmConfig, LlmConfigRequest, LlmService, ModelInfo, ProviderInfo } from './llm.service';

/** Form state. Optional values: null = not set (the model's default is used). */
interface Form {
  configName: string;
  description: string;
  providerId: number | null;
  modelId: number | null;
  maxTokens: number | null;
  temperature: number | null;
  topP: number | null;
  topK: number | null;
  stopWords: string;
  presencePenalty: number | null;
  frequencyPenalty: number | null;
  thinkingOn: boolean;
  thinkingBudget: number | null;
  reasoningEffort: string;
}

const EMPTY: Form = {
  configName: '', description: '', providerId: null, modelId: null, maxTokens: null,
  temperature: null, topP: null, topK: null, stopWords: '', presencePenalty: null, frequencyPenalty: null,
  thinkingOn: false, thinkingBudget: null, reasoningEffort: ''
};

/**
 * AI model screen. Providers and models come from the read-only master tables; the admin edits only
 * configurations (llm_config). Main fields are always shown; advanced settings are optional overrides,
 * shown only when the admin opens them and only if the chosen model accepts them.
 */
@Component({
  selector: 'app-llm-settings',
  imports: [FormsModule],
  templateUrl: './llm-settings.html',
  styleUrl: './llm-settings.css'
})
export class LlmSettings implements OnInit {
  private llm = inject(LlmService);
  private auth = inject(AuthService);

  providers = signal<ProviderInfo[]>([]);
  configs = signal<LlmConfig[]>([]);
  error = signal<string | null>(null);
  saving = signal(false);
  activatingId = signal<number | null>(null);
  editingId = signal<number | null>(null);
  showAdvanced = signal(false);
  activateAfterSave = false;

  form: Form = { ...EMPTY };
  /** Signals mirroring the form's provider / model, so the computed values below update. */
  providerId = signal<number | null>(null);
  modelId = signal<number | null>(null);

  selectedProvider = computed(() => this.providers().find(p => p.id === this.providerId()) ?? null);
  models = computed(() => this.selectedProvider()?.models ?? []);
  model = computed<ModelInfo | null>(() => this.models().find(m => m.id === this.modelId()) ?? null);
  activeConfig = computed(() => this.configs().find(c => c.active) ?? null);

  /** Advanced fields the chosen model accepts (none → the advanced section shows a note). */
  hasAdvanced = computed(() => {
    const m = this.model();
    return !!m && (m.temperatureAllowed || m.topPAllowed || m.topKAllowed || m.stopWordsAllowed
      || m.penaltyAllowed || m.thinkingAllowed || m.reasoningEffortAllowed);
  });

  ngOnInit(): void {
    this.llm.providers().subscribe({
      next: p => { this.providers.set(p); if (this.form.providerId == null && p[0]) this.pickProvider(p[0].id); },
      error: e => this.showError(e)
    });
    this.reload();
  }

  reload(): void {
    this.llm.list().subscribe({ next: c => this.configs.set(c), error: e => this.showError(e) });
  }

  pickProvider(id: number): void {
    this.form.providerId = id;
    this.providerId.set(id);
    const models = this.models();
    if (!models.some(m => m.id === this.form.modelId)) this.pickModel(models[0]?.id ?? null);
  }

  /** Changing the model clears overrides the new model does not accept. */
  pickModel(id: number | null): void {
    this.form.modelId = id;
    this.modelId.set(id);
    const m = this.model();
    if (!m) return;
    if (!m.temperatureAllowed) this.form.temperature = null;
    if (!m.topPAllowed) this.form.topP = null;
    if (!m.topKAllowed) this.form.topK = null;
    if (!m.stopWordsAllowed) this.form.stopWords = '';
    if (!m.penaltyAllowed) { this.form.presencePenalty = null; this.form.frequencyPenalty = null; }
    if (!m.thinkingAllowed) { this.form.thinkingOn = false; this.form.thinkingBudget = null; }
    if (!m.reasoningEffortAllowed) this.form.reasoningEffort = '';
  }

  edit(c: LlmConfig): void {
    this.form = {
      configName: c.configName, description: c.description ?? '', providerId: c.providerId, modelId: c.modelId,
      maxTokens: c.maxTokens, temperature: c.temperature, topP: c.topP, topK: c.topK, stopWords: c.stopWords ?? '',
      presencePenalty: c.presencePenalty, frequencyPenalty: c.frequencyPenalty, thinkingOn: c.thinkingOn,
      thinkingBudget: c.thinkingBudget, reasoningEffort: c.reasoningEffort ?? ''
    };
    this.providerId.set(c.providerId);
    this.modelId.set(c.modelId);
    this.editingId.set(c.id);
    this.showAdvanced.set(this.overrides(c).length > 0 || !!c.description);
    this.error.set(null);
  }

  resetForm(): void {
    this.form = { ...EMPTY };
    this.editingId.set(null);
    this.showAdvanced.set(false);
    this.activateAfterSave = false;
    const first = this.providers()[0];
    if (first) this.pickProvider(first.id);
  }

  save(): void {
    const f = this.form;
    if (!f.configName.trim()) { this.error.set('Enter a name for this configuration.'); return; }
    if (f.providerId == null || f.modelId == null || !this.model()) { this.error.set('Choose a provider and a model.'); return; }
    if (f.thinkingOn && !f.thinkingBudget) { this.error.set('Enter a thinking budget, or turn thinking off.'); return; }
    const req: LlmConfigRequest = {
      configName: f.configName.trim(),
      description: f.description.trim() || null,
      providerId: f.providerId,
      modelId: f.modelId,
      maxTokens: num(f.maxTokens),
      temperature: num(f.temperature),
      topP: num(f.topP),
      topK: num(f.topK),
      stopWords: f.stopWords.trim() || null,
      presencePenalty: num(f.presencePenalty),
      frequencyPenalty: num(f.frequencyPenalty),
      thinkingOn: f.thinkingOn,
      thinkingBudget: f.thinkingOn ? num(f.thinkingBudget) : null,
      reasoningEffort: f.reasoningEffort || null,
      updatedBy: this.auth.user()?.username ?? null
    };
    const id = this.editingId();
    this.saving.set(true);
    (id == null ? this.llm.create(req) : this.llm.update(id, req)).subscribe({
      next: saved => {
        this.saving.set(false);
        this.error.set(null);
        const activateNow = this.activateAfterSave && !saved.active;
        this.resetForm();
        if (activateNow) this.activate(saved); else this.reload();
      },
      error: e => { this.saving.set(false); this.showError(e); }
    });
  }

  activate(c: LlmConfig): void {
    this.activatingId.set(c.id);
    this.llm.activate(c.id, this.auth.user()?.username ?? null).subscribe({
      next: () => { this.activatingId.set(null); this.reload(); },
      error: e => { this.activatingId.set(null); this.showError(e); this.reload(); }
    });
  }

  remove(c: LlmConfig): void {
    if (!confirm(`Delete configuration "${c.configName}"?`)) return;
    this.llm.delete(c.id).subscribe({
      next: () => { if (this.editingId() === c.id) this.resetForm(); this.reload(); },
      error: e => this.showError(e)
    });
  }

  /** Short list of the advanced values a configuration sets, for the table. */
  overrides(c: LlmConfig): string[] {
    const o: string[] = [];
    if (c.temperature != null) o.push(`temperature ${c.temperature}`);
    if (c.topP != null) o.push(`top P ${c.topP}`);
    if (c.topK != null) o.push(`top K ${c.topK}`);
    if (c.stopWords) o.push(`stop words`);
    if (c.presencePenalty != null) o.push(`presence ${c.presencePenalty}`);
    if (c.frequencyPenalty != null) o.push(`frequency ${c.frequencyPenalty}`);
    if (c.thinkingOn) o.push(`thinking ${c.thinkingBudget}`);
    if (c.reasoningEffort) o.push(`effort ${c.reasoningEffort}`);
    return o;
  }

  providerClass(code: string | null | undefined): string {
    return (code ?? '').toLowerCase();
  }

  private showError(e: HttpErrorResponse): void {
    if (e.status === 0) { this.error.set('Cannot reach the server. Please check your connection and try again.'); return; }
    const body = e.error;
    let msg = '';
    try {
      const pd = typeof body === 'string' ? JSON.parse(body) : body;
      msg = pd?.detail || pd?.message || pd?.title || '';
    } catch { msg = typeof body === 'string' ? body : ''; }
    this.error.set(`${msg || e.statusText || 'Request failed'}${correlationRef(e)}`);
  }
}

/** '' / undefined / NaN → null, so empty inputs mean "not set". */
function num(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
