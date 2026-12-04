import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private http = inject(HttpClient);

  /**
   * Calls GET {apiBaseUrl}/chat/ask?userPrompt=...&conversationId=... Backend returns text/plain.
   * The conversation id selects the chat history on the server, so follow-up questions keep their context.
   */
  ask(prompt: string, conversationId: string): Observable<string> {
    const params = new HttpParams().set('userPrompt', prompt).set('conversationId', conversationId);
    return this.http.get(`${environment.apiBaseUrl}/chat/ask`, { params, responseType: 'text' });
  }
}
