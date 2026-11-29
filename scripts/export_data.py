import pandas as pd, json, sys
F=sys.argv[1]; out=sys.argv[2]
x=pd.ExcelFile(F)
M={'Event':'event','Targets':'targets','Brands':'brands','Sponsor contacts':'contacts','Sponsor campaigns':'campaigns','Sponsor interactions':'interactions','Brand qualification':'qualification','Partner opportunities':'opportunities','Opportunity history':'oppHistory','Sponsor activations':'activations','Field guide':'fieldGuide'}
D={}
for s,k in M.items():
    d=x.parse(s)
    for c in d.columns:
        if pd.api.types.is_datetime64_any_dtype(d[c]): d[c]=d[c].dt.strftime('%Y-%m-%dT%H:%M:%S')
    d=d.astype(object).where(pd.notna(d),None)
    D[k]=d.to_dict('records')
json.dump(D,open(out,'w'),default=lambda o:o.item() if hasattr(o,'item') else str(o))
print({k:len(v) for k,v in D.items()})
