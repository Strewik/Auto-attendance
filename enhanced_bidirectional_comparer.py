#!/usr/bin/env python3
"""
Enhanced Bidirectional Attendance Comparer
Ensures perfect bidirectional matching regardless of which file has longer/shorter names
"""

import pandas as pd
from difflib import get_close_matches
import re
import sys
import os

class EnhancedBidirectionalComparer:
    def __init__(self):
        self.participants_df = None
        self.class_list_df = None
        self.matched_participants = []
        self.unmatched_participants = []
        self.class_not_attended = []

    def normalize_name(self, name):
        """Remove non-alphabetic characters except spaces and normalize to lowercase"""
        return re.sub(r'[^a-zA-Z ]', '', str(name).lower()).strip()
    
    def extract_name_components(self, name):
        """Extract individual name components from a full name"""
        if pd.isna(name) or str(name).lower() in ['nan', 'none', '']:
            return []
        normalized = self.normalize_name(name)
        components = [comp.strip() for comp in normalized.split() if comp.strip()]
        return components
    
    def count_matching_components(self, name1, name2):
        """Count how many name components match between two names"""
        components1 = set(self.extract_name_components(name1))
        components2 = set(self.extract_name_components(name2))
        matching = components1.intersection(components2)
        return len(matching), matching
    
    def is_bidirectional_match(self, name1, name2, min_matches=2):
        """
        Enhanced bidirectional matching logic
        Returns True if names match in either direction with at least min_matches components
        """
        components1 = set(self.extract_name_components(name1))
        components2 = set(self.extract_name_components(name2))
        
        # Get intersection
        matching = components1.intersection(components2)
        match_count = len(matching)
        
        # Standard case: 2+ components match
        if match_count >= min_matches:
            return True, match_count, matching, "standard_match"
        
        # Bidirectional subset matching
        # Case 1: All components of name1 are in name2 (name1 is subset)
        if len(components1) >= min_matches and components1.issubset(components2):
            return True, len(components1), components1, "name1_subset_of_name2"
            
        # Case 2: All components of name2 are in name1 (name2 is subset)
        if len(components2) >= min_matches and components2.issubset(components1):
            return True, len(components2), components2, "name2_subset_of_name1"
        
        return False, match_count, matching, "no_match"

    def load_data(self, participants_file, class_list_file):
        """Load data from files"""
        try:
            # Load participants data (CSV)
            self.participants_df = pd.read_csv(participants_file, encoding='utf-8-sig')
            print(f"✅ Loaded participants from: {participants_file}")
            print(f"   Rows: {len(self.participants_df)}")
            print(f"   Columns: {list(self.participants_df.columns)}")
        except Exception as e:
            try:
                self.participants_df = pd.read_csv(participants_file, encoding='latin-1')
                print(f"✅ Loaded participants from: {participants_file} (latin-1 encoding)")
            except Exception as e2:
                print(f"❌ Error loading participants file: {e}")
                return False
                
        try:
            # Load class list data (Excel or CSV)
            if class_list_file.endswith(('.xlsx', '.xls')):
                self.class_list_df = pd.read_excel(class_list_file)
            else:
                self.class_list_df = pd.read_csv(class_list_file, encoding='utf-8-sig')
            print(f"✅ Loaded class list from: {class_list_file}")
            print(f"   Rows: {len(self.class_list_df)}")
            print(f"   Columns: {list(self.class_list_df.columns)}")
        except Exception as e:
            print(f"❌ Error loading class list file: {e}")
            return False
            
        return True

    def detect_name_columns(self):
        """Auto-detect name columns in both files"""
        # For participants file
        participants_name_col = None
        for col in self.participants_df.columns:
            col_lower = col.lower()
            if any(keyword in col_lower for keyword in ['name', 'participant', 'attendee']):
                participants_name_col = col
                break
        
        if participants_name_col is None:
            participants_name_col = self.participants_df.columns[0]
            
        # For class list file
        class_first_name_col = None
        class_last_name_col = None  
        class_full_name_col = None
        
        for col in self.class_list_df.columns:
            col_lower = col.lower()
            if 'first' in col_lower and 'name' in col_lower:
                class_first_name_col = col
            elif 'last' in col_lower and 'name' in col_lower:
                class_last_name_col = col
            elif 'full' in col_lower and 'name' in col_lower:
                class_full_name_col = col
            elif col_lower in ['name', 'full_name', 'fullname']:
                class_full_name_col = col
                
        return participants_name_col, class_first_name_col, class_last_name_col, class_full_name_col

    def deduplicate_participants(self, participants_names, participants_name_col):
        """Remove duplicate participant names and show deduplication summary"""
        print(f"\n🧹 DEDUPLICATION PROCESS:")
        print(f"   Original participants: {len(participants_names)}")
        
        # Track duplicates for reporting
        seen_names = set()
        seen_normalized = set()
        unique_names = []
        exact_duplicates = []
        normalized_duplicates = []
        
        for name in participants_names:
            if pd.isna(name) or str(name).strip() == '':
                continue
                
            name_str = str(name).strip()
            normalized_name = self.normalize_name(name_str)
            
            # Skip empty normalized names
            if not normalized_name:
                continue
            
            # Check for exact duplicates
            if name_str in seen_names:
                exact_duplicates.append(name_str)
                continue
                
            # Check for normalized duplicates (different case/spacing)
            if normalized_name in seen_normalized:
                normalized_duplicates.append(f"{name_str} (normalized: {normalized_name})")
                continue
            
            # Add to unique list
            unique_names.append(name_str)
            seen_names.add(name_str)
            seen_normalized.add(normalized_name)
        
        # Report deduplication results
        total_removed = len(exact_duplicates) + len(normalized_duplicates)
        print(f"   After deduplication: {len(unique_names)}")
        print(f"   Removed duplicates: {total_removed}")
        
        if exact_duplicates:
            print(f"   📝 Exact duplicates removed ({len(exact_duplicates)}):")
            for dup in exact_duplicates[:10]:  # Show first 10
                print(f"      • {dup}")
            if len(exact_duplicates) > 10:
                print(f"      ... and {len(exact_duplicates) - 10} more")
        
        if normalized_duplicates:
            print(f"   📝 Normalized duplicates removed ({len(normalized_duplicates)}):")
            for dup in normalized_duplicates[:10]:  # Show first 10
                print(f"      • {dup}")
            if len(normalized_duplicates) > 10:
                print(f"      ... and {len(normalized_duplicates) - 10} more")
        
        return unique_names

    def compare_attendance(self, min_matches=2):
        """Compare attendance with enhanced bidirectional matching"""
        if self.participants_df is None or self.class_list_df is None:
            print("❌ Data not loaded. Call load_data() first.")
            return False
            
        # Reset results
        self.matched_participants = []
        self.unmatched_participants = []
        self.class_not_attended = []
        
        # Detect name columns
        participants_name_col, class_first_col, class_last_col, class_full_col = self.detect_name_columns()
        
        print(f"\n📋 Column Detection:")
        print(f"   Participants: '{participants_name_col}'")
        
        # Get participant names and deduplicate them
        raw_participants_names = self.participants_df[participants_name_col].tolist()
        participants_names = self.deduplicate_participants(raw_participants_names, participants_name_col)
        
        # Get class list names
        if class_full_col:
            class_list_names = self.class_list_df[class_full_col].tolist()
            print(f"   Class List: '{class_full_col}' (full name column)")
        elif class_first_col and class_last_col:
            class_list_names = self.class_list_df.apply(
                lambda x: str(x[class_first_col]) + ' ' + str(x[class_last_col]), axis=1
            ).tolist()
            print(f"   Class List: '{class_first_col}' + '{class_last_col}' (combined)")
        else:
            class_list_names = self.class_list_df[self.class_list_df.columns[0]].tolist()
            print(f"   Class List: '{self.class_list_df.columns[0]}' (fallback)")

        print(f"\n🔍 Enhanced Bidirectional Matching:")
        print(f"   Participants: {len(participants_names)}")
        print(f"   Class Members: {len(class_list_names)}")
        print(f"   Minimum matches: {min_matches}")

        # Enhanced bidirectional matching algorithm
        # NOTE: Allow multiple participants to match same class member (for attendance scenarios)
        matched_class_indices = set()  # Track which class members have been matched
        processed_participants = set()  # Avoid processing identical participant names
        
        for participant in participants_names:
            if pd.isna(participant) or str(participant).strip() == '':
                continue
                
            # Skip exact duplicates only
            if participant in processed_participants:
                continue
            processed_participants.add(participant)
            
            best_match = None
            best_match_score = 0
            best_match_index = -1
            best_match_type = None
            best_matching_components = set()
            
            # Find the best match using enhanced bidirectional logic
            # IMPORTANT: Don't skip already matched class members - allow multiple participants per class member
            for i, class_name in enumerate(class_list_names):
                # Use enhanced bidirectional matching
                is_match, score, components, match_type = self.is_bidirectional_match(
                    participant, class_name, min_matches
                )
                
                if is_match and score > best_match_score:
                    best_match = class_name
                    best_match_score = score
                    best_match_index = i
                    best_match_type = match_type
                    best_matching_components = components
            
            # Fuzzy matching fallback
            if best_match is None:
                available_names = [self.normalize_name(class_list_names[i]) for i in range(len(class_list_names))]
                fuzzy_match = get_close_matches(self.normalize_name(participant), available_names, n=1, cutoff=0.85)
                
                if fuzzy_match:
                    for i, class_name in enumerate(class_list_names):
                        if self.normalize_name(class_name) == fuzzy_match[0]:
                            best_match = class_name
                            best_match_index = i
                            best_match_type = "fuzzy_match"
                            best_matching_components = {"fuzzy"}
                            break
            
            if best_match:
                self.matched_participants.append((participant, best_match, best_match_type, best_matching_components))
                matched_class_indices.add(best_match_index)  # Track that this class member was matched
            else:
                self.unmatched_participants.append(participant)
        
        # Find class members who didn't attend (not matched by any participant)
        self.class_not_attended = [
            class_list_names[i] 
            for i in range(len(class_list_names)) 
            if i not in matched_class_indices and str(class_list_names[i]).lower() != 'nan'
        ]
        
        return True

    def report(self):
        """Generate detailed report with match types"""
        print("\n" + "=" * 70)
        print("🎯 ENHANCED BIDIRECTIONAL ATTENDANCE REPORT")
        print("=" * 70)
        
        print(f"\n✅ MATCHED PARTICIPANTS ({len(self.matched_participants)}):")
        for participant, match, match_type, components in self.matched_participants:
            print(f"  • {participant}")
            print(f"    ↳ matched with: {match}")
            print(f"    ↳ match type: {match_type}")
            print(f"    ↳ components: {list(components) if components != {'fuzzy'} else 'fuzzy match'}")
            print()

        print(f"\n❌ UNMATCHED PARTICIPANTS ({len(self.unmatched_participants)}):")
        for participant in self.unmatched_participants:
            print(f"  • {participant}")

        print(f"\n📝 CLASS MEMBERS NOT ATTENDED ({len(self.class_not_attended)}):")
        for name in self.class_not_attended:
            print(f"  • {name}")
        
        print("\n" + "=" * 70)
        
        # Match type summary
        match_types = {}
        for _, _, match_type, _ in self.matched_participants:
            match_types[match_type] = match_types.get(match_type, 0) + 1
        
        print("📊 MATCH TYPE BREAKDOWN:")
        for match_type, count in match_types.items():
            print(f"  • {match_type.replace('_', ' ').title()}: {count}")
        
        print(f"\n📈 SUMMARY:")
        print(f"  • {len(self.matched_participants)} attended")
        print(f"  • {len(self.unmatched_participants)} unmatched participants") 
        print(f"  • {len(self.class_not_attended)} absent from class")
        print("=" * 70)

def demo_bidirectional_matching():
    """Demonstrate bidirectional matching with test cases"""
    print("🚀 DEMONSTRATING ENHANCED BIDIRECTIONAL MATCHING")
    print("=" * 60)
    
    # Create test data for both directions
    test_scenarios = [
        {
            "name": "CSV Short → Excel Long",
            "participants": pd.DataFrame({
                'Name': [
                    'Jamilah Nakato',
                    'Henry wandera', 
                    'Haydar Badawi'
                ]
            }),
            "class_list": pd.DataFrame({
                'First Name': ['Nakato', 'henry wanyama', 'Haydar Gadalla Bushra'],
                'Last Name': ['Nakimuli Jamilah', 'wandera', 'Badawi']
            })
        },
        {
            "name": "CSV Long → Excel Short", 
            "participants": pd.DataFrame({
                'Name': [
                    'Nakato Nakimuli Jamilah',
                    'henry wanyama wandera',
                    'Haydar Gadalla Bushra Badawi'
                ]
            }),
            "class_list": pd.DataFrame({
                'First Name': ['Jamilah', 'Henry', 'Haydar'],
                'Last Name': ['Nakato', 'wandera', 'Badawi']
            })
        }
    ]
    
    for scenario in test_scenarios:
        print(f"\n🧪 Testing: {scenario['name']}")
        print("-" * 40)
        
        comparer = EnhancedBidirectionalComparer()
        comparer.participants_df = scenario['participants']
        comparer.class_list_df = scenario['class_list']
        
        if comparer.compare_attendance(min_matches=2):
            comparer.report()

def main():
    """Main function"""
    if len(sys.argv) >= 3:
        participants_file = sys.argv[1]
        class_list_file = sys.argv[2]
        
        if not os.path.exists(participants_file):
            print(f"❌ Participants file not found: {participants_file}")
            return
        if not os.path.exists(class_list_file):
            print(f"❌ Class list file not found: {class_list_file}")
            return
        
        comparer = EnhancedBidirectionalComparer()
        if comparer.load_data(participants_file, class_list_file):
            if comparer.compare_attendance(min_matches=2):
                comparer.report()
    else:
        print("🎯 Enhanced Bidirectional Attendance Comparer")
        print("Usage: python enhanced_bidirectional_comparer.py <participants.csv> <class_list.xlsx>")
        print("\nOr running demo with test data...")
        demo_bidirectional_matching()

if __name__ == "__main__":
    main()
