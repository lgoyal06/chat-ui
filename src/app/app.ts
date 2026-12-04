import { Component, ElementRef, inject, signal, viewChild, afterRenderEffect, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { marked } from 'marked';
import { ChatService } from './chat.service';
import { LlmService } from './llm.service';
import { LlmSettings } from './llm-settings';
import { IntentReview } from './intent-review';
import { RefundRules } from './refund-rules';
import { AuthService } from './auth.service';
import { Login } from './login';
import { correlationRef } from './correlation.interceptor';
import { AGENT_SCOPE } from './agent-scope';

/** New id for a chat (UUID); crypto.randomUUID needs a secure context (https or localhost), so fall back. */
function newConversationId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;   // version 4
  b[8] = (b[8] & 0x3f) | 0x80;   // variant
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

interface Message {
  role: 'user' | 'assistant' | 'error';
  text: string;
  html?: string;
}

@Component({
  selector: 'app-root',
  imports: [FormsModule, LlmSettings, IntentReview, RefundRules, Login],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  private chat = inject(ChatService);
  llm = inject(LlmService);
  auth = inject(AuthService);

  view = signal<'chat' | 'settings' | 'intent-review' | 'refund-rules'>('chat');
  settingsOpen = signal(false);
  /** Mobile: sidebar drawer open/closed. */
  menuOpen = signal(false);

  /** What the agent helps with (About section and empty-chat starters). */
  readonly scope = AGENT_SCOPE;

  messages = signal<Message[]>([]);
  /** One id per chat: same for every question of this chat, new on login / New chat. */
  private conversationId = newConversationId();
  loading = signal(false);
  draft = '';

  private scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private input = viewChild<ElementRef<HTMLTextAreaElement>>('input');

  constructor() {
    // After a successful login: land on the BookMyTravelTicket agent page with a fresh conversation.
    effect(() => {
      if (this.auth.isLoggedIn()) {
        this.view.set('chat');
        this.messages.set([]);
        this.conversationId = newConversationId();
        this.focus();
      }
    });

    // Never leave a user without the required roles on the settings screen.
    effect(() => {
      if (this.view() === 'settings' && !this.auth.canManageLlmSettings()) this.view.set('chat');
      if (this.view() === 'intent-review' && !this.auth.canReviewIntents()) this.view.set('chat');
      if (this.view() === 'refund-rules' && !this.auth.canManageReferenceData()) this.view.set('chat');
    });

    // Keep the conversation scrolled to the latest message.
    afterRenderEffect(() => {
      this.messages();
      this.loading();
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  send(): void {
    const prompt = this.draft.trim();
    if (!prompt || this.loading()) return;

    this.messages.update(m => [...m, { role: 'user', text: prompt }]);
    this.draft = '';
    this.resize();
    this.loading.set(true);

    const conversationId = this.conversationId;
    this.chat.ask(prompt, conversationId).subscribe({
      next: reply => {
        if (conversationId !== this.conversationId) return;   // chat was reset meanwhile (e.g. logout)
        const html = marked.parse(reply, { async: false }) as string;
        this.messages.update(m => [...m, { role: 'assistant', text: reply, html }]);
        this.loading.set(false);
        this.focus();
      },
      error: err => {
        if (conversationId !== this.conversationId) return;
        const detail = err.status === 0
          ? 'Cannot reach the server. Please check your connection and try again.'
          : (this.problemDetail(err.error) || `Request failed (${err.status}). Please try again.`) + correlationRef(err);
        this.messages.update(m => [...m, { role: 'error', text: detail }]);
        this.loading.set(false);
        this.focus();
      }
    });
  }

  /** Asks an example question from the About / empty-chat starters. */
  askExample(question: string): void {
    if (this.loading()) return;
    this.menuOpen.set(false);
    this.view.set('chat');
    this.draft = question;
    this.send();
  }

  onKeydown(event: KeyboardEvent): void {
    // Enter sends, Shift+Enter inserts a newline.
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  newChat(): void {
    if (this.loading()) return;
    this.menuOpen.set(false);
    this.view.set('chat');
    this.messages.set([]);
    this.conversationId = newConversationId();   // server keeps the old history apart
    this.draft = '';
    this.resize();
    this.focus();
  }

  openSettings(): void {
    this.menuOpen.set(false);
    if (this.auth.canManageLlmSettings()) this.view.set('settings');
  }

  openReferenceData(page: 'refund-rules'): void {
    this.menuOpen.set(false);
    if (this.auth.canManageReferenceData()) this.view.set(page);
  }

  /** Title for the mobile top bar. */
  pageTitle(): string {
    switch (this.view()) {
      case 'settings': return 'AI model';
      case 'intent-review': return 'Assistant training';
      case 'refund-rules': return 'Refund policy';
      default: return 'BookMyTravelTicket';
    }
  }

  openIntentReview(): void {
    this.menuOpen.set(false);
    if (this.auth.canReviewIntents()) this.view.set('intent-review');
  }

  logout(): void {
    this.menuOpen.set(false);
    this.auth.logout();
    this.settingsOpen.set(false);
    this.messages.set([]);
    this.conversationId = newConversationId();
    this.loading.set(false);
    this.draft = '';
    this.view.set('chat');
  }

  openChat(): void {
    this.view.set('chat');
    this.focus();
  }

  copy(text: string): void {
    navigator.clipboard?.writeText(text);
  }

  resize(): void {
    const ta = this.input()?.nativeElement;
    if (!ta) return;
    queueMicrotask(() => {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 240) + 'px';
    });
  }

  /** Backend errors are RFC 7807 ProblemDetail JSON; show its "detail" when present. */
  private problemDetail(body: unknown): string {
    if (typeof body !== 'string') return '';
    try { const pd = JSON.parse(body); return pd.detail ?? pd.title ?? body; } catch { return body; }
  }

  private focus(): void {
    setTimeout(() => this.input()?.nativeElement.focus());
  }
}
