import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatChipsModule } from '@angular/material/chips';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSortModule } from '@angular/material/sort';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatIconModule } from '@angular/material/icon';
import { MatExpansionModule } from '@angular/material/expansion';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { RECORD_STATES } from '../../shared/record-states';
import { SearchComponent } from './search.component';
import { ConfigurationService } from 'oarng';
import { CredentialsService } from '../../services/credentials.service';
import { DashboardService } from '../../services/dashboard.service';
import { DataService } from '../../services/data.service';
import { PeopleService } from '../../services/people.service';
import { ExportService } from '../../services/export.service';
import { DownloadService } from '../../services/download.service';
import { SearchFilterService } from '../../services/search-filter.service';

describe('SearchComponent', () => {
  let component: SearchComponent;
  let fixture: ComponentFixture<SearchComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    TestBed.resetTestingModule();

    await TestBed.configureTestingModule({
      declarations: [SearchComponent],
      imports: [
        HttpClientTestingModule,
        ReactiveFormsModule,
        FormsModule,
        MatSnackBarModule,
        MatDialogModule,
        MatAutocompleteModule,
        MatInputModule,
        MatFormFieldModule,
        MatChipsModule,
        MatTableModule,
        MatPaginatorModule,
        MatSortModule,
        MatCheckboxModule,
        MatDatepickerModule,
        MatNativeDateModule,
        MatSelectModule,
        MatButtonModule,
        MatMenuModule,
        MatIconModule,
        MatExpansionModule,
        DragDropModule,
        NoopAnimationsModule
      ],
      providers: [
        {
          provide: ConfigurationService,
          useValue: {
            getConfig: jest.fn().mockReturnValue({})
          }
        },
        {
          provide: CredentialsService,
          useValue: {
            token: signal('mock-token'),
            userId: signal('testUser')
          }
        },
        {
          provide: DashboardService,
          useValue: {}
        },
        {
          provide: DataService,
          useValue: {
            dmps: signal([
              {
                id: 'dmp1',
                name: 'Test DMP',
                owner: 'Test Owner',
                primaryContact: 'Test Contact',
                modifiedDate: new Date(),
                type: 'dmp',
                status: 'published'
              }
            ]),
            daps: signal([
              {
                id: 'dap1',
                name: 'Test DAP',
                owner: 'Test Owner',
                primaryContact: 'Test Contact',
                modifiedDate: new Date(),
                type: 'dap'
              }
            ]),
            loadAll: jest.fn().mockReturnValue(of({})),
            getDmps: jest.fn().mockReturnValue(of([])),
            advancedSearch: jest.fn().mockReturnValue(of({
              rows: [
                { id: 'found-1', name: 'Found', owner: 'o', primaryContact: 'c',
                  modifiedDate: new Date(), type: 'dmp', status: 'edit' }
              ],
              failed: []
            })),
            resolveApiUrl: jest.fn().mockReturnValue('http://mock-api/'),
            credsService: {
              token: () => 'mock-token'
            }
          }
        },
        {
          provide: PeopleService,
          useValue: {
            getNISTOrganizations: jest.fn().mockReturnValue(of({})),
            searchOrgNames: jest.fn().mockReturnValue(of([])),
            getNISTPersonnel: jest.fn().mockReturnValue(of({}))
          }
        },
        {
          provide: ExportService,
          useValue: {
            exportJSON: jest.fn(),
            exportCSV: jest.fn(),
            exportPDF: jest.fn()
          }
        },
        {
          provide: DownloadService,
          useValue: {
            validateSelection: jest.fn().mockReturnValue(true),
            downloadRecords: jest.fn().mockReturnValue(of(null))
          }
        },
        {
          // the saved-filter storage is the real thing: these tests save and load through it
          provide: SearchFilterService,
          useValue: Object.assign(new SearchFilterService(), {
            buildParts: jest.fn().mockReturnValue([]),
            filterDmpOrDapList: jest.fn().mockReturnValue([])
          })
        }
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;

    // Prevent ngOnInit from running during setup
    jest.spyOn(component, 'ngOnInit');
    
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should toggle column visibility', () => {
    const initialSize = component.displayedColumns.length;
    component.toggleColumn('name', false);
    expect(component.displayedColumns.length).toBe(initialSize - 1);
    
    component.toggleColumn('name', true);
    expect(component.displayedColumns.length).toBe(initialSize);
  });


  // Download sends whatever is ticked, and refreshing the results rebuilds every
  // record as a new object — so a selection keyed on identity sends the wrong set.
  describe('selection survives a results refresh', () => {
    const rowsFor = (ids: string[], type = 'dmp') =>
      ids.map(id => ({ id, name: `Record ${id}`, owner: 'o', type } as any));

    const showResults = (ids: string[], daps: string[] = []) => {
      const ds = TestBed.inject(DataService) as any;
      ds.dmps.set(rowsFor(ids));
      ds.daps.set(rowsFor(daps, 'dap'));
      fixture.detectChanges();          // the effect drives updateDataSource, as in the app
    };

    const sentToDownload = () => {
      const download = TestBed.inject(DownloadService) as any;
      component.downloadData('json');
      return download.downloadRecords.mock.calls.at(-1)![0];
    };

    beforeEach(() => showResults(['a', 'b', 'c']));

    it('keeps a row ticked when the records are refetched', () => {
      component.selection.select(component.dataSource.data[0]);
      showResults(['a', 'b', 'c']);     // same records, new objects
      expect(component.selection.isSelected(component.dataSource.data[0])).toBe(true);
    });

    it('sends a record once when it is ticked either side of a refresh', () => {
      component.selection.select(component.dataSource.data[0]);
      showResults(['a', 'b', 'c']);
      component.selection.select(component.dataSource.data[0]);

      expect(sentToDownload().map((r: any) => r.id)).toEqual(['a']);
    });

    it('sends the record as the table holds it now, not as it was ticked', () => {
      component.selection.select(component.dataSource.data[0]);
      const ds = TestBed.inject(DataService) as any;
      ds.dmps.set([{ id: 'a', name: 'Renamed', owner: 'o', type: 'dmp' } as any]);
      ds.daps.set([]);
      fixture.detectChanges();

      expect(sentToDownload()[0].name).toBe('Renamed');
    });

    // the fallback records bundled with the app reuse one set of ids across both
    it('does not treat a dap as the dmp of the same id', () => {
      showResults(['a'], ['a']);

      const dmpRow = component.dataSource.data.find((r: any) => r.type === 'dmp')!;
      component.selection.select(dmpRow);

      const dapRow = component.dataSource.data.find((r: any) => r.type === 'dap')!;
      expect(component.selection.isSelected(dapRow)).toBe(false);
      expect(component.isAllSelected()).toBe(false);
    });

    it('does not call an empty table fully selected', () => {
      showResults([]);
      expect(component.isAllSelected()).toBe(false);
      expect(component.isPartlySelected()).toBe(false);
    });
  });

  // Nothing on this page shows a selected record that is not in the table, so one
  // left behind would be invisible until Download sent it.
  describe('when the results no longer hold a selected record', () => {
    const rowsFor = (ids: string[]) =>
      ids.map(id => ({ id, name: `Record ${id}`, owner: 'o', type: 'dmp' } as any));
    const showResults = (ids: string[]) => {
      const ds = TestBed.inject(DataService) as any;
      ds.dmps.set(rowsFor(ids)); ds.daps.set([]);
      fixture.detectChanges();
    };

    it('forgets it, so the header and Download agree with the table', () => {
      showResults(['a', 'b', 'c']);
      component.toggleAllRows();
      expect(component.isAllSelected()).toBe(true);

      showResults(['a']);

      expect(component.selection.selected.map(r => r.id)).toEqual(['a']);
      expect(component.isAllSelected()).toBe(true);
      expect(component.isPartlySelected()).toBe(false);

      const download = TestBed.inject(DownloadService) as any;
      component.downloadData('json');
      expect(download.downloadRecords.mock.calls.at(-1)![0].map((r: any) => r.id)).toEqual(['a']);
    });

    it('leaves the header unticked rather than mixed when none remain', () => {
      showResults(['a', 'b']);
      component.selection.select(component.dataSource.data[0]);

      showResults(['c']);

      expect(component.selection.selected).toEqual([]);
      expect(component.isAllSelected()).toBe(false);
      expect(component.isPartlySelected()).toBe(false);
    });
  });

  it('should clear filters', () => {
    component.searchTerm = 'test';
    component.clearFilters();
    expect(component.searchTerm).toBe('');
    expect(component.hasFilters()).toBe(false);
  });

  describe('accessible names', () => {
    const byId = (id: string): HTMLElement | null =>
      fixture.nativeElement.querySelector(`[id="${id}"]`) ?? document.getElementById(id);

    beforeEach(() => {
      component.dataSource.data = [
        { id: 'mdm1:0005', name: 'CHIPS 1.01 - 2D and WBG Reliability', type: 'dmp' },
        { id: 'mdm1:0008', name: 'CHIPS 1.02 - Gas Flow Properties', type: 'dmp' }
      ] as any;
      fixture.detectChanges();
    });

    // aria-label names the control, but a scan reads the <label> Material renders
    // around the projected content — so an empty one is reported even when the
    // name is correct. Asserting the element, not the attribute.
    it('renders no empty form label', () => {
      const empty = Array.from(
        fixture.nativeElement.querySelectorAll('label') as NodeListOf<HTMLLabelElement>
      ).filter(l => !l.textContent?.trim());

      expect(empty.map(l => l.getAttribute('for') ?? l.className)).toEqual([]);
    });

    it('names the select-all checkbox', () => {
      const input = fixture.nativeElement
        .querySelector('th.mat-column-select input[type="checkbox"]') as HTMLInputElement;

      expect(input.getAttribute('aria-label')).toBe('Select all records');
    });

    it('gives the selection column a header name', () => {
      const th = fixture.nativeElement.querySelector('th.mat-column-select') as HTMLElement;

      expect(th.textContent?.trim()).toContain('Select');
    });

    it('names every row checkbox after its own record', () => {
      const inputs: HTMLInputElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('td.mat-column-select input[type="checkbox"]')
      );

      expect(inputs.map(i => i.getAttribute('aria-label'))).toEqual([
        'Select CHIPS 1.01 - 2D and WBG Reliability',
        'Select CHIPS 1.02 - Gas Flow Properties'
      ]);
    });

    it('falls back to the record id when a record has no name', () => {
      component.dataSource.data = [{ id: 'mdm1:0099', type: 'dmp' }] as any;
      fixture.detectChanges();

      const input = fixture.nativeElement
        .querySelector('td.mat-column-select input[type="checkbox"]') as HTMLInputElement;

      expect(input.getAttribute('aria-label')).toBe('Select mdm1:0099');
    });

    it('labels both ends of the date range, which share one floating label', () => {
      component.dateFilterType = 'between';
      fixture.detectChanges();

      const start = fixture.nativeElement.querySelector('input[name="startDate"]') as HTMLInputElement;
      const end = fixture.nativeElement.querySelector('input[name="endDate"]') as HTMLInputElement;

      expect(start.getAttribute('aria-label')).toBe('Last modified, start date');
      expect(end.getAttribute('aria-label')).toBe('Last modified, end date');
    });

    // WAVE reports this floating label as orphaned because mat-select renders no native
    // control for a <label> to bind to; the association is made with aria-labelledby.
    it('associates the Last Modified Filter label with its select', () => {
      const selects: HTMLElement[] =
        Array.from(fixture.nativeElement.querySelectorAll('mat-select'));

      const names = selects.map(select =>
        (select.getAttribute('aria-labelledby') ?? '')
          .split(/\s+/)
          .filter(Boolean)
          .map(id => byId(id)?.textContent?.trim() ?? '')
          .join(' ')
      );

      expect(names.some(name => name.includes('Last Modified Filter'))).toBe(true);
    });
  });

  describe('server-side search', () => {
    let dataService: any;

    beforeEach(() => {
      dataService = TestBed.inject(DataService);
      dataService.advancedSearch.mockClear();
    });

    it('sends a built filter and the collections to search', () => {
      component.searchTerm = 'carbon';
      component.performSearch();

      expect(dataService.advancedSearch).toHaveBeenCalledTimes(1);
      const [filters] = dataService.advancedSearch.mock.calls[0];
      // each collection gets its own filter: the contact name lives in a different field
      expect(Object.keys(filters)).toEqual(['dmp', 'dap']);
      expect(JSON.stringify(filters.dmp)).toContain('carbon');
      expect(JSON.stringify(filters.dmp)).toContain('data.contributors');
      expect(JSON.stringify(filters.dap)).toContain('data.contactPoint.fn');
    });

    it('sends a typed keyword to both collections', () => {
      component.addKeyword({ value: 'Chem', chipInput: { clear: () => {} } } as any);
      component.performSearch();

      const [filters] = dataService.advancedSearch.mock.calls[0];
      for (const target of ['dmp', 'dap']) {
        const clause = (filters as any)[target].$and
          .find((cl: any) => JSON.stringify(cl).includes('data.keywords'));
        // case-insensitive and unanchored, so "Chem" finds a record tagged "biochemistry"
        expect(clause.$or[0]['data.keywords']).toEqual({ $regex: 'Chem', $options: 'i' });
      }
    });

    it('drops a keyword the user removed', () => {
      component.addKeyword({ value: 'chem', chipInput: { clear: () => {} } } as any);
      component.removeKeyword('chem');
      component.performSearch();

      expect(dataService.advancedSearch).not.toHaveBeenCalled();
      expect(component.keywords).toEqual([]);
    });

    it('shows the rows the server returned', () => {
      component.searchTerm = 'carbon';
      component.performSearch();

      expect(component.dataSource.data.map((r: any) => r.id)).toEqual(['found-1']);
      expect(component.length).toBe(1);
    });

    it('forgets a selected row the results no longer contain', () => {
      component.selection.select(component.dataSource.data[0]);
      expect(component.selection.isEmpty()).toBe(false);

      component.searchTerm = 'carbon';
      component.performSearch();

      expect(component.selection.isEmpty()).toBe(true);
    });

    // a search returns new objects, so this only holds because rows are matched
    // by id and type rather than by reference
    it('keeps a selected row the results still contain', () => {
      const kept = component.dataSource.data[0];
      component.selection.select(kept);
      dataService.advancedSearch.mockReturnValue(of({
        rows: [{ ...kept }, { id: 'found-2', type: 'dmp' }], failed: []
      }));

      component.searchTerm = 'carbon';
      component.performSearch();

      expect(component.selection.selected.map((r: any) => r.id)).toEqual([kept.id]);
      // and the surviving selection is inside the rows the table is showing
      expect(component.dataSource.data.some((r: any) => r.id === kept.id)).toBe(true);
    });

    it('does not call the endpoint when no criteria are set', () => {
      component.searchTerm = '';
      component.performSearch();

      expect(dataService.advancedSearch).not.toHaveBeenCalled();
    });

    it('reports a failed collection instead of showing it as no results', () => {
      dataService.advancedSearch.mockReturnValue(of({ rows: [], failed: ['dap'] }));

      component.searchTerm = 'carbon';
      component.performSearch();

      expect(component.searchError).toContain('DAP');
      expect(component.isLoading).toBe(false);
    });

    it('keeps live record updates out of the table while results are shown', () => {
      component.searchTerm = 'carbon';
      component.performSearch();
      expect(component.dataSource.data.map((r: any) => r.id)).toEqual(['found-1']);

      // clearing the filters hands the table back to the listing
      component.clearFilters();
      expect(component.dataSource.data.map((r: any) => r.id)).toEqual(['dmp1', 'dap1']);
    });
  });

  describe('status filter', () => {
    afterEach(() => localStorage.removeItem('filter-mine'));

    it('offers the shared state list, in workflow order', () => {
      expect(component.statuses).toBe(RECORD_STATES);
    });

    // "reviewed" used to be offered; a filter saved back then would otherwise
    // restore a value that matches no record and has no chip to switch it off
    it('drops a saved status it can no longer show', () => {
      localStorage.setItem('filter-mine', JSON.stringify({
        query: '', keywords: [], types: [], statuses: ['edit', 'reviewed'],
        hasPublication: false, dateFilterType: 'between',
      }));
      jest.spyOn(TestBed.inject(MatDialog), 'open')
        .mockReturnValue({ afterClosed: () => of('mine') } as any);

      component.loadFilters();

      expect(component.statusControl.value).toEqual(['edit']);
    });

    it('restores the statuses it does recognise', () => {
      localStorage.setItem('filter-mine', JSON.stringify({
        query: '', keywords: [], types: [], statuses: ['in press', 'unwell'],
        hasPublication: false, dateFilterType: 'between',
      }));
      jest.spyOn(TestBed.inject(MatDialog), 'open')
        .mockReturnValue({ afterClosed: () => of('mine') } as any);

      component.loadFilters();

      expect(component.statusControl.value).toEqual(['in press', 'unwell']);
    });
  });

  // The type chips choose which collections to query instead of adding a clause to
  // the query, so a type picked on its own builds no filter at all.  Nothing
  // downstream may read "no clause" as "no search": that hands back every record of
  // both types, which is the opposite of what was asked for.
  describe('a type chosen on its own still scopes the search', () => {
    let dataService: any;

    beforeEach(() => {
      dataService = TestBed.inject(DataService);
      dataService.advancedSearch.mockClear();
    });

    it('shows DAPs alone', () => {
      component.resourceTypeControl.setValue(['dap']);

      component.performSearch();

      expect(component.dataSource.data.map(r => r.id)).toEqual(['dap1']);
    });

    it('shows DMPs alone', () => {
      component.resourceTypeControl.setValue(['dmp']);

      component.performSearch();

      expect(component.dataSource.data.map(r => r.id)).toEqual(['dmp1']);
    });

    // Nothing else is set, so there is no query to send: every record of the chosen
    // collection is already in memory, and the endpoint rejects an empty filter.
    it('answers from the preloaded records instead of querying', () => {
      component.resourceTypeControl.setValue(['dap']);

      component.performSearch();

      expect(dataService.advancedSearch).not.toHaveBeenCalled();
    });

    // Only DMPs carry the publication flag, so this pair selects nothing by
    // construction.  Falling back to the full listing states the opposite.
    it('shows nothing, not everything, when the pair cannot match', () => {
      component.resourceTypeControl.setValue(['dap']);
      component.hasPaperPublication = true;

      component.performSearch();

      expect(component.dataSource.data).toEqual([]);
    });
  });

  // The pills are the only report of what the table is showing, so they have to track
  // it.  Nothing in the criteria is a signal, so a computed over them would be worked
  // out once and then stay as it was.
  it('describes the filters the table is actually showing', () => {
    const filterService = TestBed.inject(SearchFilterService);
    (filterService.buildParts as jest.Mock).mockReturnValue(['Type: dap']);

    component.resourceTypeControl.setValue(['dap']);
    component.performSearch();

    expect(component.filterParts()).toEqual(['Type: dap']);
    expect(component.activeFilterCount()).toBe(1);

    component.clearFilters();

    expect(component.filterParts()).toEqual([]);
  });

  // One case per control, because the gap was a single control nobody had tried on
  // its own.  The invariant is what the user ends up looking at, not which transport
  // answered, so it holds wherever the narrowing happens.
  describe('every criterion narrows the table', () => {
    const ALL_RECORDS = 2;          // the mock data service holds one DMP and one DAP

    const only: [string, (c: SearchComponent) => void][] = [
      ['free text',          c => { c.searchTerm = 'carbon'; }],
      ['an org unit',        c => { c.orgUnitControl.setValue('Material Measurement Laboratory'); }],
      ['an owner',           c => { c.ownerControl.setValue('Plante, Raymond'); }],
      ['a status',           c => { c.statusControl.setValue(['edit']); }],
      ['a publication tick', c => { c.hasPaperPublication = true; }],
      ['a date',             c => { c.dateFilterType = 'exact'; c.exactDate = new Date(2026, 5, 1); }],
      ['a type',             c => { c.resourceTypeControl.setValue(['dap']); }],
      ['a keyword',          c => { c.keywords = ['chem']; }],
    ];

    it.each(only)('narrows the table when the only criterion is %s', (_label, set) => {
      set(component);

      component.performSearch();

      expect(component.dataSource.data.length).toBeLessThan(ALL_RECORDS);
    });
  });
});
