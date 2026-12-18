import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialogModule } from '@angular/material/dialog';
import { RouterTestingModule } from '@angular/router/testing';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltip, MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { By } from '@angular/platform-browser';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { signal } from '@angular/core';
import { MenuItemComponent } from './menu-item.component';
import { MenuItem } from '../custom-sidenav/custom-sidenav.component';
import { ConfigurationService } from 'oarng';
import { CredentialsService } from '../../services/credentials.service';
import { DashboardService } from '../../services/dashboard.service';
import { DataService } from '../../services/data.service';

describe('MenuItemComponent', () => {
  let component: MenuItemComponent;
  let fixture: ComponentFixture<MenuItemComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    TestBed.resetTestingModule();

    await TestBed.configureTestingModule({
      declarations: [MenuItemComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        MatSnackBarModule,
        MatDialogModule,
        NoopAnimationsModule,
        // Without these the list, icon and tooltip directives never instantiate,
        // so the template renders as inert markup and asserting on it proves nothing.
        MatListModule,
        MatIconModule,
        MatTooltipModule,
        MatMenuModule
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
          useValue: {}
        }
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MenuItemComponent);
    component = fixture.componentInstance;
    
    // Set the required item input with correct MenuItem properties
    const mockMenuItem: MenuItem = {
      key: 'test',
      name: 'Test Menu Item',
      icon: 'test-icon',
      link: '/test',
      subItems: []
    };
    
    fixture.componentRef.setInput('item', mockMenuItem);
    fixture.componentRef.setInput('collapsed', false);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize with nestedMenuOpened as false', () => {
    expect(component.nestedMenuOpened()).toBe(false);
  });

  it('should set active item', () => {
    const testItem: MenuItem = {
      key: 'active',
      name: 'Active Item',
      icon: 'active-icon',
      link: '/active'
    };
    
    component.setActive(testItem);
    expect(component.activeItem).toBe(testItem);
  });

  it('should identify internal routes correctly', () => {
    const internalItem: MenuItem = {
      key: 'internal',
      name: 'Internal',
      icon: 'internal-icon',
      link: '/internal'
    };
    
    const externalItem: MenuItem = {
      key: 'external',
      name: 'External',
      icon: 'external-icon',
      link: 'https://external.com'
    };
    
    expect(component.isInternalRoute(internalItem)).toBe(true);
    expect(component.isInternalRoute(externalItem)).toBe(false);
  });

  it('names a collapsed leaf item with a tooltip and an aria-label', () => {
    fixture.componentRef.setInput('item', {
      key: 'dash', name: 'Dashboard', icon: 'dashboard', link: '/dashboard'
    } as MenuItem);
    fixture.componentRef.setInput('collapsed', true);
    fixture.detectChanges();

    const link = fixture.debugElement.query(By.directive(MatTooltip));
    expect(link.injector.get(MatTooltip).message).toBe('Dashboard');
    expect(link.nativeElement.getAttribute('aria-label')).toBe('Dashboard');
  });

  it('sets no tooltip while the item name is on screen', () => {
    fixture.componentRef.setInput('item', {
      key: 'dash', name: 'Dashboard', icon: 'dashboard', link: '/dashboard'
    } as MenuItem);
    fixture.componentRef.setInput('collapsed', false);
    fixture.detectChanges();

    const link = fixture.debugElement.query(By.directive(MatTooltip));
    expect(link.injector.get(MatTooltip).message).toBeFalsy();
  });

  it('names a collapsed parent item with a tooltip', () => {
    fixture.componentRef.setInput('item', {
      key: 'new', name: 'Create New', icon: 'add', link: '#',
      subItems: [{ key: 'dmp', name: 'DMP', icon: 'add', link: '/dmp' }]
    } as MenuItem);
    fixture.componentRef.setInput('collapsed', true);
    fixture.detectChanges();

    const link = fixture.debugElement.query(By.directive(MatTooltip));
    expect(link.injector.get(MatTooltip).message).toBe('Create New');
  });

  it('opens a collapsed parent\'s sub-items in a flyout', () => {
    fixture.componentRef.setInput('item', {
      key: 'createNew', name: 'Create New…', icon: 'add', link: '#',
      subItems: [
        { key: 'createDmp', name: 'Data Management Plan', icon: 'description', link: '/dmp' },
        { key: 'createDap', name: 'Digital Asset Publication', icon: 'folder', link: 'https://example.test/dap' }
      ]
    } as MenuItem);
    fixture.componentRef.setInput('collapsed', true);
    fixture.detectChanges();

    const trigger = fixture.debugElement.query(By.directive(MatMenuTrigger));
    expect(trigger).toBeTruthy();

    trigger.injector.get(MatMenuTrigger).openMenu();
    fixture.detectChanges();

    const items = document.querySelectorAll('.mat-mdc-menu-item');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Data Management Plan');
    expect(items[1].textContent).toContain('Digital Asset Publication');

    trigger.injector.get(MatMenuTrigger).closeMenu();
    fixture.detectChanges();
  });

  it('uses the inline list, not a flyout, when expanded', () => {
    fixture.componentRef.setInput('item', {
      key: 'createNew', name: 'Create New…', icon: 'add', link: '#',
      subItems: [{ key: 'createDmp', name: 'Data Management Plan', icon: 'description', link: '/dmp' }]
    } as MenuItem);
    fixture.componentRef.setInput('collapsed', false);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(MatMenuTrigger))).toBeNull();
  });

  it('should toggle nested menu when item has subItems', () => {
    const itemWithSubItems: MenuItem = {
      key: 'parent',
      name: 'Parent Item',
      icon: 'parent-icon',
      link: '/parent',
      subItems: [
        { key: 'child', name: 'Child', icon: 'child-icon', link: '/child' }
      ]
    };
    
    fixture.componentRef.setInput('item', itemWithSubItems);
    fixture.detectChanges();
    
    component.toggleNestedMenu();
    expect(component.nestedMenuOpened()).toBe(true);
    
    component.toggleNestedMenu();
    expect(component.nestedMenuOpened()).toBe(false);
  });
});
