import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ConfigurationService } from 'oarng';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

/** NSD answers an org query with one map of id to name per organisation level. */
export type OrgsByLevel = Record<string, Record<string, string>>;

export interface NISTPerson {
  peopleID: number;
  lastName: string;
  firstName: string;
  midName: string;
  altLastName: string | null;
  altFirstName: string | null;
  buildingCode: string;
  buildingID: number;
  buildingName: string;
  divisionName: string;
  divisionNumber: string;
  divisionOrgID: number;
  emailAddress: string;
  faxNumber: string | null;
  nistUsername: string;
  orcid: string | null;
  ouName: string;
  ouNumber: string;
  ouOrgID: number;
  phoneNumber: string | null;
  site: string;
  siteID: number;
  staffType: string;
  staffTypeID: number;
  [key: string]: any; // For additional unknown properties
}

@Injectable({ providedIn: 'root' })
export class PeopleService {
  private http = inject(HttpClient);
  private configSvc = inject(ConfigurationService);

  private peopleAPI = '';
  private orgAPI = '';
  private personAPI = '';

  constructor() {
    const config = this.configSvc.getConfig<any>();
    const nsd = (config?.staffdir?.serviceEndpoint as string) ?? '';

    if (nsd) {
      const base = nsd.replace(/\/?$/, '/');
      this.peopleAPI = `${base}people/index`;
      this.orgAPI = `${base}orgs/index`;
      this.personAPI = `${base}people/`;
    } else {
      // config servers predating staffdir.serviceEndpoint publish the three URLs flat
      this.peopleAPI = config['peopleURL'] || '';
      this.orgAPI = config['orgURL'] || '';
      this.personAPI = config['personURL'] || '';
    }
  }

  /**
   * Get a list of NIST personnel matching the search term.
   * @param searchTerm Query string, e.g. "lastName=Smith"
   */
  getNISTPersonnel(searchTerm: string): Observable<NISTPerson[]> {
    const url = `${this.peopleAPI}?${searchTerm}`;
    // console.log('peopleAPI:', url);
    return this.http.get<NISTPerson[]>(url).pipe(
      catchError(err => {
        console.error('Error fetching NIST personnel:', err);
        return of([]);
      })
    );
  }

  /**
   * Get a single NIST person by search term (e.g. ID or username).
   * @param searchTerm Path or query string for the person endpoint.
   */
  getNISTPerson(searchTerm: string): Observable<NISTPerson> {
    const url = `${this.personAPI}${searchTerm}`;
    // console.log('personAPI:', url);
    return this.http.get<NISTPerson>(url).pipe(
      catchError(err => {
        console.error('Error fetching NIST person:', err);
        return of({} as NISTPerson);
      })
    );
  }

  /**
   * Get a list of NIST organizations matching the search term.
   * @param searchTerm Query string, e.g. "divisionName=ITL"
   */
  /**
   * The org names worth offering as suggestions for what the user has typed so far.
   * NSD answers with a map per organisation level, so the names have to be flattened
   * out of it; a level's own key matches too, which is how a division or group code
   * finds its name.
   */
  searchOrgNames(query: string): Observable<string[]> {
    if (query.length < 2) return of([]);

    return this.getNISTOrganizations(query.toUpperCase()).pipe(
      map(raw => {
        const q = query.toLowerCase();
        const names = Object.entries(raw)
          .flatMap(([level, orgs]) => Object.values(orgs)
            .filter(name => name &&
              (name.toLowerCase().includes(q) || level.toLowerCase().includes(q))));
        return Array.from(new Set(names)).sort();
      })
    );
  }

  getNISTOrganizations(searchTerm: string): Observable<OrgsByLevel> {
    const url = `${this.orgAPI}?${searchTerm}`;
    return this.http.get<OrgsByLevel>(url).pipe(
      catchError(err => {
        console.error('Error fetching NIST organizations:', err);
        return of({} as OrgsByLevel);
      })
    );
  }
}