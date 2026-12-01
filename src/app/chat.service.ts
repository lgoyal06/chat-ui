import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private http = inject(HttpClient);

  /** Calls GET {apiBaseUrl}/chat/ask?userPrompt=... Backend returns text/plain. */
  ask(prompt: string): Observable<string> {
    const params = new HttpParams().set('userPrompt', prompt);
    return this.http.get(`${environment.apiBaseUrl}/chat/ask`, { params, responseType: 'text' });
  }
}
