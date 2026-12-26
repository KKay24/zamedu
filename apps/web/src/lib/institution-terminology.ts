import { InstitutionType } from '@zamedu/types';

const TERTIARY_TYPES = new Set<InstitutionType>([
  InstitutionType.COLLEGE,
  InstitutionType.UNIVERSITY,
  InstitutionType.VOCATIONAL,
]);

const SCHOOL_TYPES = new Set<InstitutionType>([
  InstitutionType.ECE,
  InstitutionType.PRIMARY,
  InstitutionType.SECONDARY,
  InstitutionType.COMBINED_SCHOOL,
]);

export interface LearnerTerminology {
  isTertiary: boolean;
  isSchool: boolean;
  learnerSingular: string;
  learnerPlural: string;
  contactSingular: string;
  contactPlural: string;
  navLabel: string;
  directoryTitle: string;
  directoryDescription: string;
  defaultRelationship: string;
  relationshipPlaceholder: string;
  searchAdmissionsPlaceholder: string;
  noContactsMessage: string;
  addContactHeading: string;
  addContactButton: string;
  emergencyNameLabel: string;
  emergencyPhoneLabel: string;
  emergencyRelationLabel: string;
}

export function isTertiaryInstitutionType(type?: InstitutionType | string | null): boolean {
  if (!type) return false;
  return TERTIARY_TYPES.has(type as InstitutionType);
}

export function isSchoolInstitutionType(type?: InstitutionType | string | null): boolean {
  if (!type) return false;
  return SCHOOL_TYPES.has(type as InstitutionType);
}

export function getLearnerTerminology(
  type?: InstitutionType | string | null,
): LearnerTerminology {
  if (isTertiaryInstitutionType(type)) {
    return {
      isTertiary: true,
      isSchool: false,
      learnerSingular: 'Student',
      learnerPlural: 'Students',
      contactSingular: 'Next of Kin',
      contactPlural: 'Next of Kin',
      navLabel: 'Students & Next of Kin',
      directoryTitle: 'Students & Next of Kin Directory',
      directoryDescription:
        'Manage student profiles, next of kin details, programme enrolments, bulk CSV imports, transfers, and printable ID cards.',
      defaultRelationship: 'Next of Kin',
      relationshipPlaceholder: 'Spouse / Parent / Sibling',
      searchAdmissionsPlaceholder: 'Search by application #, applicant name, or next of kin...',
      noContactsMessage: 'No next of kin recorded yet.',
      addContactHeading: 'Add Next of Kin',
      addContactButton: 'Save Next of Kin',
      emergencyNameLabel: 'Next of Kin Name',
      emergencyPhoneLabel: 'Next of Kin Phone',
      emergencyRelationLabel: 'Relationship',
    };
  }

  if (isSchoolInstitutionType(type)) {
    return {
      isTertiary: false,
      isSchool: true,
      learnerSingular: 'Pupil',
      learnerPlural: 'Pupils',
      contactSingular: 'Guardian',
      contactPlural: 'Guardians',
      navLabel: 'Pupils & Guardians',
      directoryTitle: 'Pupils & Guardians Directory',
      directoryDescription:
        'Manage pupil profiles, parent/guardian relationships, class enrolments, bulk CSV imports, transfers, and printable ID cards.',
      defaultRelationship: 'Parent',
      relationshipPlaceholder: 'Mother / Father / Guardian',
      searchAdmissionsPlaceholder: 'Search by application #, applicant name, or guardian...',
      noContactsMessage: 'No guardians linked yet.',
      addContactHeading: 'Link New Guardian',
      addContactButton: 'Link Guardian',
      emergencyNameLabel: 'Emergency Contact Name',
      emergencyPhoneLabel: 'Emergency Phone',
      emergencyRelationLabel: 'Relation',
    };
  }

  // Neutral fallback (e.g. Platform Super Admin viewing mixed institutions)
  return {
    isTertiary: false,
    isSchool: false,
    learnerSingular: 'Student',
    learnerPlural: 'Students',
    contactSingular: 'Guardian / Next of Kin',
    contactPlural: 'Guardians / Next of Kin',
    navLabel: 'Students & Contacts',
    directoryTitle: 'Students & Guardians Directory',
    directoryDescription:
      'Manage learner profiles, guardian or next of kin relationships, enrolments, bulk CSV imports, transfers, and printable ID cards.',
    defaultRelationship: 'Next of Kin',
    relationshipPlaceholder: 'Parent / Spouse / Guardian',
    searchAdmissionsPlaceholder: 'Search by application #, applicant name, or contact...',
    noContactsMessage: 'No contacts linked yet.',
    addContactHeading: 'Link Contact',
    addContactButton: 'Save Contact',
    emergencyNameLabel: 'Emergency Contact / Next of Kin Name',
    emergencyPhoneLabel: 'Emergency Phone',
    emergencyRelationLabel: 'Relation',
  };
}
