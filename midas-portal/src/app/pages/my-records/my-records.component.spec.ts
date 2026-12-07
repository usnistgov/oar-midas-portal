import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { SubjectLabelService } from 'oarng';
import { RouterTestingModule } from '@angular/router/testing';
import { ActivatedRoute } from '@angular/router';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { signal, NO_ERRORS_SCHEMA } from '@angular/core';
import { of, delay, throwError } from 'rxjs';

import { RECORD_STATES } from '../../shared/record-states';
import { MyRecordsComponent } from './my-records.component';
import { DataService } from '../../services/data.service';
import { CredentialsService } from '../../services/credentials.service';
import { SearchFilterService } from '../../services/search-filter.service';
import { ConfigurationService, PermissionsService, GroupsService } from 'oarng';
import { PeopleService } from '../../services/people.service';

// All three records have testuser in admin; dmp-2 is owned by testuser.
// ACLs now arrive on the records themselves, as they do from the API.
const defaultAcls: Record<string, any> = {
  'dmp-1': { read: [], write: [], admin: ['testuser'], delete: [] },
  'dmp-2': { read: [], write: [], admin: ['testuser'], delete: [] },
  'dap-1': { read: [], write: [], admin: ['testuser'], delete: [] }
};

const mockDmps = [
  { id: 'dmp-1', name: 'DMP One', owner: 'other-user', type: 'DMP', status: 'edit', modifiedDate: '' },
  { id: 'dmp-2', name: 'DMP Two', owner: 'testuser',   type: 'DMP', status: 'edit', modifiedDate: '' }
];

const mockDaps = [
  { id: 'dap-1', name: 'DAP One', owner: 'another-user', type: 'DAP', status: 'edit', modifiedDate: '' }
];

function withAcls(records: any[], acls: Record<string, any>) {
  return records.map(r => ({ ...r, acls: acls[r.id] }));
}

function makeProviders(aclOverride?: Record<string, any>) {
  const acls = aclOverride ?? defaultAcls;
  return [
    {
      provide: DataService,
      useValue: {
        dmps: signal(withAcls(mockDmps, acls) as any),
        daps: signal(withAcls(mockDaps, acls) as any),
        loadAll: jest.fn().mockReturnValue(of(null)),
        resolveApiUrl: jest.fn().mockReturnValue('http://mock-api/')
      }
    },
    {
      provide: CredentialsService,
      useValue: {
        token: signal('mock-token'),
        userId: signal('testuser'),
        userAttributes: signal({ winId: 'testuser-win' })
      }
    },
    {
      provide: PermissionsService,
      useValue: {
        getAcls: jest.fn().mockImplementation((record: { id: string }) =>
          of(acls[record.id] ?? { read: [], write: [], admin: [], delete: [] })
        )
      }
    },
    {
      provide: GroupsService,
      useValue: { getGroups: jest.fn().mockReturnValue(of([])) }
    },
    {
      provide: PeopleService,
      useValue: {
        getNISTOrganizations: jest.fn().mockReturnValue(of({})),
        searchOrgNames: jest.fn().mockReturnValue(of([]))
      }
    },
    {
      provide: SearchFilterService,
      useValue: {
        filterDmpOrDapList: jest.fn().mockImplementation((list: any[]) => list),
        buildParts: jest.fn().mockReturnValue([])
      }
    },
    {
      provide: ConfigurationService,
      useValue: { getConfig: jest.fn().mockReturnValue({}) }
    },
    {
      provide: ActivatedRoute,
      useValue: { queryParams: of({}) }
    }
  ];
}

describe('MyRecordsComponent', () => {
  let component: MyRecordsComponent;
  let fixture: ComponentFixture<MyRecordsComponent>;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        NoopAnimationsModule,
        FormsModule,
        ReactiveFormsModule,
        MatAutocompleteModule
      ],
      providers: makeProviders(),
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    fixture = TestBed.createComponent(MyRecordsComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('status filter and badge', () => {
    it('offers the shared state list, in workflow order', () => {
      expect(component.statuses).toBe(RECORD_STATES);
    });

    it('colours and labels a state the old mapping ignored', () => {
      expect(component.getStatusClass('in press')).toBe('status-neutral');
      expect(component.statusLabel('in press')).toBe('In Press');
    });
  });

  describe('admin records filter', () => {
    it('includes records where user is in acls.admin and is not owner', fakeAsync(() => {
      component.ngOnInit();
      tick(500); // waitForToken setTimeout
      tick();    // flush observables

      // dmp-1: owner='other-user', admin=['testuser'] → include
      const ids = component.dataSource.data.map((r: any) => r.id);
      expect(ids).toContain('dmp-1');
    }));

    it('includes records where user is the owner', fakeAsync(() => {
      component.ngOnInit();
      tick(500);
      tick();

      // dmp-2: owner='testuser' → include regardless of admin ACL
      const ids = component.dataSource.data.map((r: any) => r.id);
      expect(ids).toContain('dmp-2');
    }));

    it('excludes records where user is neither owner nor in acls.admin', fakeAsync(() => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        declarations: [MyRecordsComponent],
        imports: [
          HttpClientTestingModule,
          RouterTestingModule,
          NoopAnimationsModule,
          FormsModule,
          ReactiveFormsModule,
          MatAutocompleteModule
        ],
        providers: makeProviders({
          'dmp-1': { read: [], write: [], admin: ['testuser'], delete: [] },
          'dmp-2': { read: [], write: [], admin: [], delete: [] },
          'dap-1': { read: [], write: [], admin: ['someone-else'], delete: [] }
        }),
        schemas: [NO_ERRORS_SCHEMA]
      });
      const f = TestBed.createComponent(MyRecordsComponent);
      const c = f.componentInstance;
      c.ngOnInit();
      tick(500);
      tick();

      const ids = c.dataSource.data.map((r: any) => r.id);
      expect(ids).toContain('dmp-1');      // admin
      expect(ids).toContain('dmp-2');      // owner
      expect(ids).not.toContain('dap-1');  // neither
    }));
  });

});

describe('waitForToken cancellation', () => {
  it('does not call loadAll after component is destroyed', fakeAsync(() => {
    TestBed.resetTestingModule();
    const tokenSignal = signal<string | null>(null);
    const providers = makeProviders();
    const loadAllMock = jest.fn().mockReturnValue(of(null));
    const dataProviderIdx = providers.findIndex(p => (p as any).provide === DataService);
    (providers[dataProviderIdx] as any).useValue = {
      ...(providers[dataProviderIdx] as any).useValue,
      loadAll: loadAllMock,
    };
    const credsProviderIdx = providers.findIndex(p => (p as any).provide === CredentialsService);
    (providers[credsProviderIdx] as any).useValue = {
      ...(providers[credsProviderIdx] as any).useValue,
      token: tokenSignal,
    };

    TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [HttpClientTestingModule, RouterTestingModule, NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule],
      providers: [...providers],
      schemas: [NO_ERRORS_SCHEMA]
    });

    const fixture = TestBed.createComponent(MyRecordsComponent);
    fixture.componentInstance.ngOnInit();

    // Destroy before token arrives
    fixture.destroy();

    // Now provide the token — waitForToken would normally fire
    tokenSignal.set('late-token');
    tick(200);

    expect(loadAllMock).not.toHaveBeenCalled();
  }));
});

describe('MyRecordsComponent — query param pre-filter', () => {
  let component: MyRecordsComponent;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        NoopAnimationsModule,
        FormsModule,
        ReactiveFormsModule,
        MatAutocompleteModule
      ],
      providers: [
        ...makeProviders().filter(p => (p as any).provide !== ActivatedRoute),
        { provide: ActivatedRoute, useValue: { queryParams: of({ type: 'DMP' }) } }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    const fixture = TestBed.createComponent(MyRecordsComponent);
    component = fixture.componentInstance;
  });

  it('pre-sets resourceTypeControl when ?type=DMP is in the URL', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    expect(component.resourceTypeControl.value).toEqual(['dmp']);
  }));
});

describe('subjectPermLevel()', () => {
  let component: MyRecordsComponent;
  let fixture: ComponentFixture<MyRecordsComponent>;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        NoopAnimationsModule,
        FormsModule,
        ReactiveFormsModule,
        MatAutocompleteModule
      ],
      providers: makeProviders(),
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    fixture = TestBed.createComponent(MyRecordsComponent);
    component = fixture.componentInstance;
  });

  it('returns null when acls is missing for the record', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();
    component.aclsMap.set({});
    expect(component.subjectPermLevel('dmp-1', 'alice')).toBeNull();
  }));

  // the permission manager grants write without read, and the panel shows such a
  // subject under Update; requiring read here hid them from the record's tabs
  it('treats write without read as update, as the permission manager does', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();
    component.aclsMap.set({ 'dmp-1': { read: [], write: ['alice'], admin: [], delete: [] } });
    expect(component.subjectPermLevel('dmp-1', 'alice')).toBe('update');
  }));

  // mdm1:0004: rperlner held write only and vanished from the Update tab while
  // the access control panel listed him
  it('keeps every subject of a real record, at the level the panel shows', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();
    component.aclsMap.set({
      'mdm1:0004': {
        read:   ['TestId', 'grp0:public', 'cnd7', 'grg2'],
        write:  ['rperlner', 'cnd7', 'grg2'],
        admin:  ['TestId', 'mnm16', 'cnd7'],
        delete: ['cnd7']
      }
    });

    expect(component.subjectPermLevel('mdm1:0004', 'rperlner')).toBe('update');
    expect(component.subjectPermLevel('mdm1:0004', 'grg2')).toBe('update');
    expect(component.subjectPermLevel('mdm1:0004', 'cnd7')).toBe('admin');
    expect(component.subjectPermLevel('mdm1:0004', 'grp0:public')).toBe('view');

    // no subject of the record may be dropped
    const placed = component.recordSubjectsByLevel('mdm1:0004').flatMap(g => g.subjects);
    expect(placed.sort()).toEqual(component.recordSubjects('mdm1:0004').sort());
  }));
});

describe('recordSubjects()', () => {
  let component: MyRecordsComponent;
  let fixture: ComponentFixture<MyRecordsComponent>;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        NoopAnimationsModule,
        FormsModule,
        ReactiveFormsModule,
        MatAutocompleteModule
      ],
      providers: makeProviders(),
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    fixture = TestBed.createComponent(MyRecordsComponent);
    component = fixture.componentInstance;
  });

  it('returns all unique subjects across all ACL arrays for a record', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();
    component.aclsMap.set({
      'dmp-1': { read: ['alice', 'bob'], write: ['alice'], admin: ['carol'], delete: [] }
    });
    const subjects = component.recordSubjects('dmp-1');
    expect(subjects).toContain('alice');
    expect(subjects).toContain('bob');
    expect(subjects).toContain('carol');
    expect(subjects.length).toBe(3); // no duplicates
  }));

  it('returns empty array when record has no ACL entry', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();
    component.aclsMap.set({});
    expect(component.recordSubjects('missing-record')).toEqual([]);
  }));
});

describe('getSubjectsForLevel() — one entry per subject', () => {
  let component: MyRecordsComponent;
  let fixture: ComponentFixture<MyRecordsComponent>;
  const labelsSignal = signal<Record<string, string>>({});

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [HttpClientTestingModule, RouterTestingModule, NoopAnimationsModule,
                FormsModule, ReactiveFormsModule, MatAutocompleteModule],
      providers: [
        ...makeProviders(),
        { provide: SubjectLabelService, useValue: { labels: labelsSignal, resolve: jest.fn() } }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    fixture = TestBed.createComponent(MyRecordsComponent);
    component = fixture.componentInstance;
  });

  // A group's name holds a comma of its own — "Security Test, Validation and
  // Measurement Group (77305)" is one group — so the table must keep every
  // subject a separate entry. Joining them read as one run of unrelated names.
  it('keeps each label a separate entry even when labels contain commas', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    component.aclsMap.set({
      'dmp-1': { read: [], write: [], admin: ['TestId', '77305', 'as2'], delete: [] }
    });
    labelsSignal.set({
      '77305': 'Security Test, Validation and Measurement Group (77305)',
      as2: 'Ashley Smith'
    });

    const names = component.getSubjectsForLevel('dmp-1', 'admin').map(s => s.label);

    expect(names).toEqual([
      'TestId', 'Security Test, Validation and Measurement Group (77305)', 'Ashley Smith'
    ]);
  }));

  it('says which entries are groups so the comma in a group name reads as its own', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    component.aclsMap.set({
      'dmp-1': { read: [], write: [], admin: ['77305', 'as2'], delete: [] }
    });
    labelsSignal.set({
      '77305': 'Security Test, Validation and Measurement Group (77305)',
      as2: 'Ashley Smith'
    });

    const entries = component.getSubjectsForLevel('dmp-1', 'admin');

    expect(entries.find(e => e.label.endsWith('(77305)'))!.group).toBe(true);
    expect(entries.find(e => e.label === 'Ashley Smith')!.group).toBe(false);
  }));
});

describe('recordSubjectsByLevel()', () => {
  let component: MyRecordsComponent;
  let fixture: ComponentFixture<MyRecordsComponent>;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        NoopAnimationsModule,
        FormsModule,
        ReactiveFormsModule,
        MatAutocompleteModule
      ],
      providers: makeProviders(),
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    fixture = TestBed.createComponent(MyRecordsComponent);
    component = fixture.componentInstance;
  });

  it('groups subjects by their permission level', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();
    // alice=admin (r+w+a+d), bob=update (r+w), carol=view (r only)
    component.aclsMap.set({
      'dmp-1': {
        read: ['alice', 'bob', 'carol'],
        write: ['alice', 'bob'],
        admin: ['alice'],
        delete: ['alice']
      }
    });
    const grouped = component.recordSubjectsByLevel('dmp-1');
    const adminEntry = grouped.find(g => g.level === 'admin');
    const updateEntry = grouped.find(g => g.level === 'update');
    const viewEntry = grouped.find(g => g.level === 'view');
    expect(adminEntry?.subjects).toContain('alice');
    expect(updateEntry?.subjects).toContain('bob');
    expect(viewEntry?.subjects).toContain('carol');
  }));

  it('groups a write-only subject under update rather than dropping it', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();
    // dave has write but not read, which the permission manager allows
    component.aclsMap.set({
      'dmp-1': { read: [], write: ['dave'], admin: [], delete: [] }
    });
    const grouped = component.recordSubjectsByLevel('dmp-1');
    expect(grouped.find(g => g.level === 'update')?.subjects).toContain('dave');
  }));
});

describe('loadAllAcls()', () => {
  let component: MyRecordsComponent;
  let getAcls: jest.Mock;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    getAcls = jest.fn();
    const providers = makeProviders();
    const idx = providers.findIndex(p => (p as any).provide === PermissionsService);
    (providers[idx] as any).useValue = { getAcls };

    await TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        NoopAnimationsModule,
        FormsModule,
        ReactiveFormsModule,
        MatAutocompleteModule
      ],
      providers,
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    component = TestBed.createComponent(MyRecordsComponent).componentInstance;
  });

  // The listings already carry acls, so the initial load must issue no
  // per-record requests at all.
  it('builds the acl map from the loaded records without fetching', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    expect(getAcls).not.toHaveBeenCalled();
    expect(component.aclsMap()['dmp-1']).toEqual(defaultAcls['dmp-1']);
    expect(component.aclsMap()['dap-1']).toEqual(defaultAcls['dap-1']);
  }));

  it('skips records the API returned without acls', fakeAsync(() => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    (component as any).dataService.dmps.set([{ id: 'dmp-9', name: 'No ACLs', owner: 'x', type: 'DMP' }]);
    (component as any).dataService.daps.set([]);

    component.ngOnInit();
    tick(500);
    tick();

    expect(component.aclsMap()['dmp-9']).toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  }));
});

describe('onPermissionsChanged()', () => {
  let component: MyRecordsComponent;
  let fixture: ComponentFixture<MyRecordsComponent>;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    const aclsForAsync = defaultAcls;
    const providers = makeProviders();
    const permsProviderIdx = providers.findIndex(p => (p as any).provide === PermissionsService);
    (providers[permsProviderIdx] as any).useValue = {
      getAcls: jest.fn().mockImplementation((record: { id: string }) =>
        of(aclsForAsync[record.id] ?? { read: [], write: [], admin: [], delete: [] }).pipe(delay(1))
      )
    };

    await TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        NoopAnimationsModule,
        FormsModule,
        ReactiveFormsModule,
        MatAutocompleteModule
      ],
      providers,
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    fixture = TestBed.createComponent(MyRecordsComponent);
    component = fixture.componentInstance;
  });

  // selecting a row is how the drawer gets opened, and how the page learns which
  // records an in-flight save might belong to
  const openDrawerFor = (c: MyRecordsComponent, id: string) => {
    const row = c.dataSource.data.find((r: any) => r.id === id);
    c.selection.select(row as any);
  };

  it('refetches only the records opened since the last refresh', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    const getAcls = (component as any).permsSvc.getAcls as jest.Mock;
    getAcls.mockClear();
    openDrawerFor(component, 'dmp-1');

    component.onPermissionsChanged();
    tick(10);

    // one request for the record actually opened, not one per record in the portal
    expect(getAcls).toHaveBeenCalledTimes(1);
    expect(getAcls.mock.calls[0][0].id).toBe('dmp-1');
  }));

  it.each(['another record', 'no records'])(
    'refreshes the edited record if the user selects %s before the save completes',
    fakeAsync((nextSelection: string) => {
      component.ngOnInit();
      tick(500);
      tick();

      const updatedAcls = { ...defaultAcls['dmp-1'], read: ['newuser'] };
      const getAcls = (component as any).permsSvc.getAcls as jest.Mock;
      getAcls.mockImplementation((record: { id: string }) =>
        of(record.id === 'dmp-1' ? updatedAcls : defaultAcls[record.id]).pipe(delay(1))
      );
      openDrawerFor(component, 'dmp-1');

      // The drawer emits its change event only after the pending save completes.
      of(void 0).pipe(delay(5)).subscribe(() => component.onPermissionsChanged());
      component.selection.clear();
      if (nextSelection === 'another record') openDrawerFor(component, 'dmp-2');
      tick(10);

      expect(component.aclsMap()['dmp-1']).toEqual(updatedAcls);
      expect(component.getSubjectsForLevel('dmp-1', 'view').map(s => s.label)).toContain('newuser');
    })
  );

  // mdm1:0004 held rperlner in write only. The panel listed him, the Update tab
  // did not, so granting someone write looked like it had not taken effect.
  it('shows a newly granted write-only subject in the update tab', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    const granted = { ...defaultAcls['dmp-1'], write: ['rperlner'] };
    const getAcls = (component as any).permsSvc.getAcls as jest.Mock;
    getAcls.mockImplementation((record: { id: string }) =>
      of(record.id === 'dmp-1' ? granted : defaultAcls[record.id]).pipe(delay(1))
    );

    openDrawerFor(component, 'dmp-1');
    of(void 0).pipe(delay(5)).subscribe(() => component.onPermissionsChanged());
    tick(10);

    expect(component.aclsMap()['dmp-1'].write).toContain('rperlner');
    expect(component.getSubjectsForLevel('dmp-1', 'update').map(s => s.label)).toContain('rperlner');

    // and nothing the record names may go unlisted
    const placed = component.recordSubjectsByLevel('dmp-1').flatMap(g => g.subjects);
    expect(placed.sort()).toEqual(component.recordSubjects('dmp-1').sort());
  }));

  // The record listings carry acls as well.  A listing fetched before the edit
  // used to replace the whole map and put the old permissions back, which is how
  // the table came to show a different level from the panel beside it.
  it('does not let a stale record listing revert a refreshed record', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    const granted = { ...defaultAcls['dmp-1'], admin: ['newadmin'] };
    const getAcls = (component as any).permsSvc.getAcls as jest.Mock;
    getAcls.mockImplementation((record: { id: string }) =>
      of(record.id === 'dmp-1' ? granted : defaultAcls[record.id]).pipe(delay(1))
    );

    openDrawerFor(component, 'dmp-1');
    of(void 0).pipe(delay(5)).subscribe(() => component.onPermissionsChanged());
    tick(10);
    expect(component.getSubjectsForLevel('dmp-1', 'admin').map(s => s.label)).toContain('newadmin');

    // a rebuild from the listing already in memory must not undo it
    (component as any).rebuildFromRecords();

    expect(component.aclsMap()['dmp-1'].admin).toContain('newadmin');
    expect(component.getSubjectsForLevel('dmp-1', 'admin').map(s => s.label)).toContain('newadmin');
  }));

  it('refreshes again on a second edit of the same record', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    // the drawer emits once per subject change, so granting two people fires twice
    // with no selection change in between
    openDrawerFor(component, 'dmp-1');
    component.onPermissionsChanged();
    tick(10);

    const getAcls = (component as any).permsSvc.getAcls as jest.Mock;
    getAcls.mockClear();

    component.onPermissionsChanged();
    tick(10);

    expect(getAcls).toHaveBeenCalledTimes(1);
    expect(getAcls.mock.calls[0][0].id).toBe('dmp-1');
  }));

  it('stops refreshing a record once the drawer has moved off it', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    openDrawerFor(component, 'dmp-1');
    component.onPermissionsChanged();
    tick(10);
    component.selection.clear();
    component.onPermissionsChanged();   // flushes the record that was still open
    tick(10);

    const getAcls = (component as any).permsSvc.getAcls as jest.Mock;
    getAcls.mockClear();

    component.onPermissionsChanged();
    tick(10);

    expect(getAcls).not.toHaveBeenCalled();
  }));

  it('warns and keeps rendering when a refetch fails', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    const getAcls = (component as any).permsSvc.getAcls as jest.Mock;
    getAcls.mockReturnValue(throwError(() => new Error('403')));
    const snack = jest.spyOn((component as any).snackBar, 'open');
    openDrawerFor(component, 'dmp-1');

    expect(() => { component.onPermissionsChanged(); tick(10); }).not.toThrow();
    expect(snack).toHaveBeenCalled();
    // the previously loaded acls are still shown
    expect(component.aclsMap()['dmp-1']).toEqual(defaultAcls['dmp-1']);
  }));

  it('applies the refetched acls to the table', fakeAsync(() => {
    component.ngOnInit();
    tick(500);
    tick();

    const getAcls = (component as any).permsSvc.getAcls as jest.Mock;
    getAcls.mockReturnValue(
      of({ read: ['newuser'], write: [], admin: ['testuser'], delete: [] }).pipe(delay(1))
    );
    openDrawerFor(component, 'dmp-1');

    component.onPermissionsChanged();
    tick(10);

    expect(component.aclsMap()['dmp-1'].read).toEqual(['newuser']);
  }));
});

// Issue: after editing a role the row checkboxes stop tracking the drawer — a
// refresh rebuilds every row as a new object, so anything keyed on identity breaks.
describe('selection survives a record refresh', () => {
  let component: MyRecordsComponent;
  let fixture: ComponentFixture<MyRecordsComponent>;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      declarations: [MyRecordsComponent],
      imports: [HttpClientTestingModule, RouterTestingModule, NoopAnimationsModule,
                FormsModule, ReactiveFormsModule, MatAutocompleteModule],
      providers: makeProviders(),
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    fixture = TestBed.createComponent(MyRecordsComponent);
    component = fixture.componentInstance;
  });

  const rebuild = () => { (component as any).buildAdminRecords(); tick(); };

  it('keeps a row checked after the records are rebuilt', fakeAsync(() => {
    component.ngOnInit(); tick(500); tick();

    component.selection.select(component.dataSource.data.find((r: any) => r.id === 'dmp-1')!);
    rebuild();

    const rebuilt = component.dataSource.data.find((r: any) => r.id === 'dmp-1')!;
    expect(component.selection.isSelected(rebuilt)).toBe(true);
  }));

  it('does not leave the drawer claiming more records than the table shows checked', fakeAsync(() => {
    component.ngOnInit(); tick(500); tick();

    for (const r of component.dataSource.data) component.selection.select(r);
    const before = component.selectedRecords().length;
    rebuild();

    const checked = component.dataSource.data.filter((r: any) => component.selection.isSelected(r));
    expect(checked.length).toBe(before);
    expect(component.selectedRecords().length).toBe(checked.length);
  }));

  // the header checkbox read "mixed" over rows that were all ticked, and clicking it
  // could then neither check nor clear them
  it('keeps the header checkbox and select-all working after a rebuild', fakeAsync(() => {
    component.ngOnInit(); tick(500); tick();

    for (const r of component.dataSource.filteredData) component.selection.select(r);
    rebuild();

    expect(component.dataSource.filteredData.every(r => component.selection.isSelected(r))).toBe(true);
    expect(component.isAllSelected()).toBe(true);

    component.toggleAllRows();
    expect(component.isAllSelected()).toBe(false);
    expect(component.dataSource.filteredData.some(r => component.selection.isSelected(r))).toBe(false);

    component.toggleAllRows();
    expect(component.isAllSelected()).toBe(true);
  }));

  // an edit can take away the user's own admin, dropping the record from the table
  const revokeOwnAdminOn = (id: string) => {
    const getAcls = (component as any).permsSvc.getAcls as jest.Mock;
    getAcls.mockImplementation((r: { id: string }) =>
      of(r.id === id ? { read: [], write: [], admin: [], delete: [] } : defaultAcls[r.id])
        .pipe(delay(1)));
  };

  it('drops a record from the selection once it is no longer the user to share', fakeAsync(() => {
    component.ngOnInit(); tick(500); tick();

    for (const id of ['dmp-1', 'dmp-2']) {
      component.selection.select(component.dataSource.data.find((r: any) => r.id === id)!);
    }
    revokeOwnAdminOn('dmp-1');
    of(void 0).pipe(delay(5)).subscribe(() => component.onPermissionsChanged());
    tick(10);

    expect(component.dataSource.data.map((r: any) => r.id)).not.toContain('dmp-1');
    expect(component.selectedRecords().map(r => r.id)).not.toContain('dmp-1');
    expect(component.selectedRecords().map(r => r.id)).toContain('dmp-2');
  }));

  // dropping a record is not the user asking for the panel back
  it('leaves the drawer closed when a refresh takes a record away', fakeAsync(() => {
    component.ngOnInit(); tick(500); tick();

    for (const id of ['dmp-1', 'dmp-2']) {
      component.selection.select(component.dataSource.data.find((r: any) => r.id === id)!);
    }
    component.drawerOpen.set(false);
    revokeOwnAdminOn('dmp-1');
    of(void 0).pipe(delay(5)).subscribe(() => component.onPermissionsChanged());
    tick(10);

    expect(component.selectedRecords().map(r => r.id)).toEqual(['dmp-2']);
    expect(component.drawerOpen()).toBe(false);
  }));

  // a listing that fails comes back empty; that says nothing about who may share what
  it('keeps the selection when a record merely stops being listed', fakeAsync(() => {
    component.ngOnInit(); tick(500); tick();

    for (const r of component.dataSource.data) component.selection.select(r);
    const before = component.selectedRecords().map(r => r.id).sort();

    (component as any).dataService.dmps.set([]);
    rebuild();

    expect(component.selectedRecords().map(r => r.id).sort()).toEqual(before);
  }));

  // The header checkbox speaks for the filtered rows. With a record selected but
  // filtered out of view it used to read mixed over rows that were all ticked, and
  // clicking it could neither check nor clear them.
  describe('with a record selected but filtered out of view', () => {
    const showOnly = (id: string) => {
      const svc = (component as any).filterService.filterDmpOrDapList as jest.Mock;
      svc.mockImplementation((list: any[]) => list.filter(r => r.id === id));
    };

    it('judges the header checkbox on the rows the filter leaves', fakeAsync(() => {
      component.ngOnInit(); tick(500); tick();

      for (const r of component.dataSource.data) component.selection.select(r);
      showOnly('dmp-1');
      component.applyFilters();

      expect(component.dataSource.filteredData.map((r: any) => r.id)).toEqual(['dmp-1']);
      expect(component.isAllSelected()).toBe(true);
      expect(component.isPartlySelected()).toBe(false);
    }));

    it('clears and re-checks the filtered rows, and says so', fakeAsync(() => {
      component.ngOnInit(); tick(500); tick();

      for (const r of component.dataSource.data) component.selection.select(r);
      showOnly('dmp-1');
      component.applyFilters();

      component.toggleAllRows();
      expect(component.isAllSelected()).toBe(false);
      // nothing on view is ticked, so the header must not claim a mixed state
      expect(component.isPartlySelected()).toBe(false);
      // and a record the filter hides keeps whatever it had
      expect(component.selectedRecords().map(r => r.id)).toContain('dmp-2');

      component.toggleAllRows();
      expect(component.isAllSelected()).toBe(true);
    }));
  });

  // A selection change reopens the drawer, so a background refresh must not report
  // one. Rebuilding by clearing and re-selecting would, and would spring open a
  // drawer the user had just closed.
  it('reports no selection change when a refresh keeps the same records', fakeAsync(() => {
    component.ngOnInit(); tick(500); tick();

    component.selection.select(component.dataSource.data[0]);
    component.drawerOpen.set(false);

    let announced = 0;
    const sub = component.selection.changed.subscribe(() => announced++);
    rebuild();
    sub.unsubscribe();

    expect(announced).toBe(0);
    expect(component.drawerOpen()).toBe(false);
  }));
});
