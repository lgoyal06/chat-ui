import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { correlationRef } from './correlation.interceptor';
import { LlmConfig, LlmConfigRequest, LlmService, ModelInfo, Provider, ProviderInfo } from './llm.service';

@Component({
  selector: 'app-llm-settings',
  imports: [FormsModule],
  templateUrl: './llm-settings.html',
  styleUrl: './llm-settings.css'
})
export class LlmSettings implements OnInit {
  private llm = inject(LlmService);

  /** Providers with their models and per-model rules (GET /api/llm/providers, live from the DB). */
  providers = signal<ProviderInfo[]>([]);
  configs = signal<LlmConfig[]>([]);
  error = signal<string | null>(null);
  saving = signal(false);
  activatingId = signal<number | null>(null);
  activateAfterSave = false;

  // Form state
  editingId = signal<number | null>(null);
  provider = signal<Provider | null>(null);
  modelName = '';
  temperature = 0.7;
  maxTokens: number | null = null;

  selectedProvider = computed(() => this.providers().find(p => p.provider === this.provider()) ?? null);
  /** Currently active configuration (shown in the header). */
  activeConfig = computed(() => this.configs().find(c => c.active) ?? null);

  /** Models of the selected provider. */
  modelsForProvider = computed(() => this.selectedProvider()?.models ?? []);
  /** Every known model, for labels in the table/header. */
  private allModels = computed(() => this.providers().flatMap(p => p.models));
  /** Rules of the selected model (temperature allowed/range, token defaults). */
  selectedModel = signal<ModelInfo | null>(null);

  ngOnInit(): void {
    this.llm.providers().subscribe({
      next: providers => {
        this.providers.set(providers);
        const first = providers[0];
        if (!this.provider() && first) this.onProviderChange(first.provider);
      },
      error: e => this.showError(e)
    });
    this.reload();
  }

  reload(): void {
    this.llm.list().subscribe({ next: c => this.configs.set(c), error: e => this.showError(e) });
  }

  onProviderChange(p: Provider): void {
    this.provider.set(p);
    // Keep the current model if it belongs to this provider, otherwise pick the first one.
    const models = this.modelsForProvider();
    this.pickModel(models.some(m => m.code === this.modelName) ? this.modelName : (models[0]?.code ?? ''));
  }

  edit(c: LlmConfig): void {
    this.editingId.set(c.id);
    this.provider.set(c.provider);
    const models = this.modelsForProvider();
    const supported = models.some(m => m.code === c.modelName);
    this.pickModel(supported ? c.modelName : (models[0]?.code ?? ''), false);
    if (c.temperature != null) this.temperature = this.clampTemperature(c.temperature);
    this.maxTokens = c.maxTokens;
    this.error.set(null);
  }

  resetForm(): void {
    this.editingId.set(null);
    this.modelName = '';
    this.temperature = 0.7;
    this.activateAfterSave = false;
    const first = this.providers()[0];
    if (first) this.onProviderChange(first.provider);
  }

  save(): void {
    const provider = this.provider();
    if (!provider || !this.modelName.trim()) {
      this.error.set('Choose a provider and one of its models.');
      return;
    }
    if (!this.modelsForProvider().some(m => m.code === this.modelName)) {
      this.error.set('Choose a model from the supported list for this provider.');
      return;
    }
    const req: LlmConfigRequest = {
      provider,
      modelName: this.modelName.trim(),
      // Providers like Anthropic reject sampling options, so send no temperature for them.
      temperature: this.temperatureSupported() ? this.temperature : null,
      maxTokens: this.maxTokens || null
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

  /** Persists the active flag in the backend DB (only one row can be active). */
  activate(c: LlmConfig): void {
    this.activatingId.set(c.id);
    this.llm.activate(c.id).subscribe({
      next: () => { this.activatingId.set(null); this.reload(); },
      error: e => { this.activatingId.set(null); this.showError(e); this.reload(); }   // reload resets the radio
    });
  }

  remove(c: LlmConfig): void {
    if (!confirm(`Delete ${c.provider} / ${c.modelName}?`)) return;
    this.llm.delete(c.id).subscribe({
      next: () => { if (this.editingId() === c.id) this.resetForm(); this.reload(); },
      error: e => this.showError(e)
    });
  }

  /** CSS modifier for provider colour badges, e.g. 'anthropic' / 'openai'. */
  providerClass(code: string | null): string {
    return (code ?? '').toLowerCase();
  }

  /** Number of models offered for a provider (shown on the provider tile). */
  modelsFor(provider: Provider): number {
    return this.providers().find(p => p.provider === provider)?.models.length ?? 0;
  }

  /** Temperature can be set only if the selected model accepts it (llm_model.supports_temperature). */
  temperatureSupported(): boolean {
    return this.selectedModel()?.supportsTemperature ?? false;
  }

  minTemperature(): number { return this.selectedModel()?.minTemperature ?? 0; }
  maxTemperature(): number { return this.selectedModel()?.maxTemperature ?? 1; }

  /** Selects a model and applies its rules; resetTokens=false keeps the max tokens being edited. */
  pickModel(code: string, resetTokens = true): void {
    this.modelName = code;
    const model = this.modelsForProvider().find(m => m.code === code) ?? null;
    this.selectedModel.set(model);
    if (!model) return;
    this.temperature = this.clampTemperature(this.temperature);
    if (resetTokens) this.maxTokens = model.defaultMaxTokens;
  }

  providerLabel(code: string): string {
    return this.providers().find(p => p.provider === code)?.label ?? code;
  }

  modelLabel(code: string): string {
    return this.allModels().find(m => m.code === code)?.label ?? code;
  }

  private clampTemperature(t: number): number {
    return Math.min(Math.max(t, this.minTemperature()), this.maxTemperature());
  }

  private showError(e: HttpErrorResponse): void {
    if (e.status === 0) { this.error.set('Cannot reach the server. Please check your connection and try again.'); return; }
    const body = e.error;
    const msg = typeof body === 'string' ? body : body?.detail || body?.message || body?.error || e.statusText;
    this.error.set(`${e.status}: ${msg}${correlationRef(e)}`);
  }
}
