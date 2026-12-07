import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { PeopleService } from './people.service';
import { ConfigurationService } from '../../../../lib/dist/oarng';

describe('PeopleService', () => {
  function serviceWith(config: any): { svc: PeopleService, http: HttpTestingController } {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        PeopleService,
        { provide: ConfigurationService, useValue: { getConfig: () => config } }
      ]
    });
    return {
      svc: TestBed.inject(PeopleService),
      http: TestBed.inject(HttpTestingController)
    };
  }

  it('builds the NSD endpoints from staffdir.serviceEndpoint', () => {
    const { svc, http } = serviceWith({
      staffdir: { serviceEndpoint: 'https://localhost/midas/nsd/oar1' }
    });

    svc.getNISTPersonnel('SMITH').subscribe();
    http.expectOne('https://localhost/midas/nsd/oar1/people/index?SMITH').flush([]);

    svc.getNISTOrganizations('ITL').subscribe();
    http.expectOne('https://localhost/midas/nsd/oar1/orgs/index?ITL').flush([]);

    svc.getNISTPerson('42').subscribe();
    http.expectOne('https://localhost/midas/nsd/oar1/people/42').flush({});

    http.verify();
  });

  it('tolerates a trailing slash on the endpoint', () => {
    const { svc, http } = serviceWith({
      staffdir: { serviceEndpoint: 'https://localhost/midas/nsd/oar1/' }
    });

    svc.getNISTPersonnel('SMITH').subscribe();
    http.expectOne('https://localhost/midas/nsd/oar1/people/index?SMITH').flush([]);
    http.verify();
  });

  // config servers that predate the staffdir migration still publish the URLs flat
  it('falls back to the legacy flat URL keys', () => {
    const { svc, http } = serviceWith({
      peopleURL: 'https://legacy/nsd/oar1/people/index',
      orgURL: 'https://legacy/nsd/oar1/orgs/index',
      personURL: 'https://legacy/nsd/oar1/people'
    });

    svc.getNISTPersonnel('SMITH').subscribe();
    http.expectOne('https://legacy/nsd/oar1/people/index?SMITH').flush([]);

    svc.getNISTOrganizations('ITL').subscribe();
    http.expectOne('https://legacy/nsd/oar1/orgs/index?ITL').flush([]);

    http.verify();
  });

  // Both filter panels offer the same org suggestions, so the flattening and the
  // matching live here rather than once per page.
  describe('searchOrgNames', () => {
    const NSD_ORGS = {
      OU:       { '61': 'Information Technology Laboratory (61)' },
      DIVISION: { '6110': 'Advanced Network Technologies Division (6110)',
                  '6120': 'Applied and Computational Mathematics Division (6120)' },
      GROUP:    { '61101': 'Advanced Network Technologies Division (6110)' }
    };

    function names(query: string, orgs: any = NSD_ORGS): string[] {
      const { svc, http } = serviceWith({
        staffdir: { serviceEndpoint: 'https://localhost/midas/nsd/oar1' }
      });
      let out: string[] = [];
      svc.searchOrgNames(query).subscribe(v => out = v);
      http.expectOne(`https://localhost/midas/nsd/oar1/orgs/index?${query.toUpperCase()}`)
          .flush(orgs);
      http.verify();
      return out;
    }

    it('offers every level, sorted and without repeats', () => {
      expect(names('division')).toEqual([
        'Advanced Network Technologies Division (6110)',
        'Applied and Computational Mathematics Division (6120)'
      ]);
    });

    it('matches on a level name as well as an org name', () => {
      expect(names('group')).toEqual(['Advanced Network Technologies Division (6110)']);
    });

    // typing the first letter of an org would otherwise ask NSD for every org there is
    it('asks for nothing until there are two characters to go on', () => {
      const { svc, http } = serviceWith({
        staffdir: { serviceEndpoint: 'https://localhost/midas/nsd/oar1' }
      });
      let out: string[] | undefined;
      svc.searchOrgNames('i').subscribe(v => out = v);

      expect(out).toEqual([]);
      http.verify();
    });
  });

});
