import { Component, ElementRef, inject, signal, viewChild, afterRenderEffect, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { marked } from 'marked';
import { ChatService } from './chat.service';
import { LlmService } from './llm.service';
import { LlmSettings } from './llm-settings';
import { AuthService } from './auth.service';
import { Login } from './login';
import { correlationRef } from './correlation.interceptor';

interface Message {
  role: 'user' | 'assistant' | 'error';
  text: string;
  html?: string;
}

@Component({
  selector: 'app-root',
  imports: [FormsModule, LlmSettings, Login],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  private chat = inject(ChatService);
  llm = inject(LlmService);
  auth = inject(AuthService);

  view = signal<'chat' | 'settings'>('chat');
  settingsOpen = signal(false);
  /** Mobile: sidebar drawer open/closed. */
  menuOpen = signal(false);

  messages = signal<Message[]>([]);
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
        this.focus();
      }
    });

    // Never leave a user without the required roles on the settings screen.
    effect(() => {
      if (this.view() === 'settings' && !this.auth.canManageLlmSettings()) this.view.set('chat');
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

    this.chat.ask(prompt).subscribe({
      next: reply => {
        const html = marked.parse(reply, { async: false }) as string;
        this.messages.update(m => [...m, { role: 'assistant', text: reply, html }]);
        this.loading.set(false);
        this.focus();
      },
      error: err => {
        const detail = err.status === 0
          ? 'Cannot reach the server. Please check your connection and try again.'
          : (this.problemDetail(err.error) || `Request failed (${err.status}). Please try again.`) + correlationRef(err);
        this.messages.update(m => [...m, { role: 'error', text: detail }]);
        this.loading.set(false);
        this.focus();
      }
    });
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
    this.draft = '';
    this.resize();
    this.focus();
  }

  openSettings(): void {
    this.menuOpen.set(false);
    if (this.auth.canManageLlmSettings()) this.view.set('settings');
  }

  logout(): void {
    this.menuOpen.set(false);
    this.auth.logout();
    this.settingsOpen.set(false);
    this.messages.set([]);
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
