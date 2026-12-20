from difflib import SequenceMatcher
import re

def verify(claim,evidence):
 terms=set(re.findall(r"[\w.%-]+",claim.lower())); ranked=[]
 for e in evidence:
  text=str(e.get('text','')); words=set(re.findall(r"[\w.%-]+",text.lower())); overlap=len(terms&words)/max(1,len(terms)); ranked.append((overlap,e))
 ranked.sort(key=lambda x:x[0],reverse=True); found=[e for s,e in ranked if s>=0.2]
 if not found: status='NOT FOUND IN UPLOADED SOURCES'
 else:
  nums=set(re.findall(r"\b\d+(?:[,.]\d+)?%?\b",claim)); other=[set(re.findall(r"\b\d+(?:[,.]\d+)?%?\b",str(e.get('text','')))) for e in found]
  if len(nums)>0 and any(n and not nums.issubset(n) for n in other): status='NEEDS REVIEW'
  else: status='PARTIALLY VERIFIED'
 return {"claim":claim,"status":status,"evidence":found,"method":"lexical overlap and numeric presence; human review required","confidence_components":{"lexical_match":round(ranked[0][0],3) if ranked else 0}}
