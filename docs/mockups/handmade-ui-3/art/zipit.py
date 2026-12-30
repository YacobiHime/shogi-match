import zipfile,glob,os
names={'bg1-classroom':'背景1 空き教室','bg2-night':'背景2 夜の町','bg3-venue':'背景3 会場の壇','bg4-washitsu':'背景4 和室','bg5-street':'背景5 帰り道','bg6-room':'背景6 居間','titles':'題字','parts':'部品','icons':'アイコン'}
with zipfile.ZipFile('sai2-templates.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    z.writestr('readme.txt','\ufeff'+'\r\n'.join(['下敷きのファイル名','']+[f'{k}.psd : {v}' for k,v in names.items()])+'\r\n')
    for k in names:z.write(f'psd/{k}.psd',f'{k}.psd')
