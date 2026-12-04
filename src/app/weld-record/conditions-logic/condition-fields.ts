/* The fields a condition editor offers (admin/condition-editor), in named sections. Each place builds its
   own list from what it can read when its rule is checked. */

export interface ConditionOption { value: string; label: string; }

export interface EditorField {
  key: string;
  /* as shown in the field droplist */
  label: string;
  /* a set list (Yes/No included) is picked from a droplist; no options = the value is typed */
  options?: ConditionOption[];
  /* not offered, but still shown on a clause saved with it */
  hidden?: boolean;
  /* offered only as the top group's only clause, and then compared with "is" and nothing else
     (Qualifications' User field) */
  alone?: boolean;
}

export interface EditorSection { name: string; fields: EditorField[]; }
