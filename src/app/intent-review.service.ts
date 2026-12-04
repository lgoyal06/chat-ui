import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

export type ReviewStatus = 'NEW' | 'APPROVED' | 'REJECTED';

/** A question that intent routing almost matched (table intent_review). Digits are masked as '#'. */
export interface ReviewItem {
  id: number;
  questionText: string;
  topIntent: string;
  topScore: number;
  secondIntent: string | null;
  secondScore: number | null;
  status: ReviewStatus;
  approvedIntent: string | null;
  approvedExampleId: number | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

/** One page of questions still to review (page is 0-based). */
export interface ReviewPage {
  items: ReviewItem[];
  total: number;
  page: number;
  size: number;
}

export const PAGE_SIZES = [25, 50, 100] as const;

/** A question the assistant understands (active intent example). */
export interface Example {
  id: number;
  intent: string;
  exampleText: string;
  active: boolean;
  /** Who approved it, and when. */
  createdBy: string | null;
  createdAt: string | null;
}

/** One intent from the intent master table: code (used in APIs), business name and help text. */
export interface IntentInfo {
  code: string;
  name: string;
  description: string;
}

/** One page of examples (page is 0-based). */
export interface ExamplePage {
  items: Example[];
  total: number;
  page: number;
  size: number;
}

export interface AddResult {
  item: ReviewItem;
  reloadPublished: boolean;
  nodesNotified: number;
}

/** Talks to IntentReviewController (/api/intent-review/**). */
@Injectable({ providedIn: 'root' })
export class IntentReviewService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/intent-review`;

  /** Questions still to review (NEW), highest score first. */
  pending(page: number, size: number): Observable<ReviewPage> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<ReviewPage>(this.base, { params });
  }

  /** Rejected questions, most recently reviewed first. */
  rejected(page: number, size: number): Observable<ReviewPage> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<ReviewPage>(`${this.base}/rejected`, { params });
  }

  /** Questions the assistant understands (read-only), newest first. */
  examples(page: number, size: number): Observable<ExamplePage> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<ExamplePage>(`${this.base}/supported`, { params });
  }

  counts(): Observable<Record<ReviewStatus, number>> {
    return this.http.get<Record<ReviewStatus, number>>(`${this.base}/counts`);
  }

  intents(): Observable<IntentInfo[]> {
    return this.http.get<IntentInfo[]>(`${this.base}/intents`);
  }

  addExample(id: number, intent: string, exampleText: string, reviewedBy: string): Observable<AddResult> {
    return this.http.post<AddResult>(`${this.base}/${id}/add-example`, { intent, exampleText, reviewedBy });
  }

  reject(id: number, reviewedBy: string): Observable<ReviewItem> {
    return this.http.post<ReviewItem>(`${this.base}/${id}/reject`, { reviewedBy });
  }
}
