"""Build Tago in Blender. Run: blender -b -t 4 --python tago-blender.py."""
import bpy, math, gzip, json
from mathutils import Vector
from math import pi
from pathlib import Path
out=Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)

# Anatomical pivots in Blender coordinates. Front points toward negative Y.
nodes={}
# World positions are also exported as local transforms for the browser.
def joint(name,loc,parent=None):
    n=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(n)
    n.empty_display_size=.045;n.parent=nodes.get(parent);n["world"]=list(loc)
    n.location=Vector(loc)-(Vector(n.parent["world"]) if n.parent else Vector())
    nodes[name]=n
joint("body",(0,0,1.09))
joint("head",(0,-.005,2.14),"body")
joint("blink", (0,-.249,2.507),"head")
joint("mouth",(0,-.252,2.325),"head")
joint("jaw",(0,-.199,2.322),"head")
joint("armR",(.31,0,1.99),"body")
joint("foreR",(.49,-.045,1.64),"armR")
joint("handR",(.385,-.29,1.565),"foreR")
joint("armL",(-.31,0,1.99),"body")
joint("foreL",(-.475,-.04,1.59),"armL")
joint("handL",(-.28,-.30,1.49),"foreL")
joint("book",(-.12,-.316,1.53),"body")
joint("legR",(.16,0,1.15))
joint("legL",(-.16,0,1.15))

hexes={"skin":"c98b61","cheek":"d99870","nose":"ca825f","crease":"9e5a44","ear":"ab6b52",
"beard":"777065","beardL":"aea495","brow":"65574a","hair":"776e60","white":"f3ede2","iris":"53634a","pupil":"1f2a24","glint":"ffffff",
"lips":"9b5544","mouth":"442824","teeth":"ebe4d1","tongue":"ba695c","cap":"495438","capBand":"606c46","capBadge":"d0bc83","leaf":"354634",
"shirt":"d4b78b","seam":"b29871","vest":"586849","vestDark":"444f37","vestBorder":"788561","zip":"c6b990","dark":"3d4532","pants":"595944","pocket":"686750","boots":"68513a","sole":"352d25","lace":"998467",
"book":"334d46","paper":"f0e2ba","paperSide":"cab78a","ink":"526655","pencil":"c2a06a"}
mats={}
def lin(n):return n/12.92 if n<=.04045 else ((n+.055)/1.055)**2.4
for name,hex in hexes.items():
    rgb=[int(hex[i:i+2],16)/255 for i in (0,2,4)]
    m=bpy.data.materials.new(name);m.diffuse_color=(*[lin(c) for c in rgb],1)
    mats[name]=m
parts=[]
def finish(o,name,mat,node,smooth=True):
    o.name=name;o.data.materials.append(mats[mat])
    for p in o.data.polygons:p.use_smooth=smooth
    o.parent=nodes[node]
    o.location-=Vector(nodes[node]["world"])
    parts.append((o,node,mat))
    return o
def ell(name,loc,scale,mat,node,seg=12,rings=8,rot=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=rings,location=loc)
    o=bpy.context.object;o.scale=scale
    if rot:o.rotation_euler=rot
    return finish(o,name,mat,node)
def box(name,loc,sizes,mat,node,bevel=.015,rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object;o.dimensions=sizes
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if rot:o.rotation_euler=rot
    if bevel:
        mod=o.modifiers.new("Cantos redondeados","BEVEL");mod.width=bevel;mod.segments=2
        mod=o.modifiers.new("Normales de superficie","WEIGHTED_NORMAL")
    return finish(o,name,mat,node,False)
def capsule(name,a,b,r,mat,node,depth=1):
    a,b=Vector(a),Vector(b);axis=b-a
    q=Vector((0,0,1)).rotation_difference(axis.normalized())
    return ell(name,(a+b)/2,(r,r*depth,axis.length/2+r*.66),mat,node,12,8,q.to_euler())
def lathe(name,rings,mat,node,segments=20):
    v=[];faces=[]
    for z,w,d,y in rings:
        for i in range(segments):
            a=2*pi*i/segments;v.append((w*math.cos(a),y+d*math.sin(a),z))
    faces.append(tuple(reversed(range(segments))))
    for j in range(len(rings)-1):
        for i in range(segments):
            k=j*segments+i;l=j*segments+(i+1)%segments
            faces.append((k,l,l+segments,k+segments))
    faces.append(tuple((len(rings)-1)*segments+i for i in range(segments)))
    me=bpy.data.meshes.new(name);me.from_pydata(v,[],faces);me.update()
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    return finish(o,name,mat,node)
def seam(name,a,b,r,mat,node):return capsule(name,a,b,r,mat,node,1)

lathe("Camisa de campo",[(1.18,.245,.133,0),(1.22,.263,.155,0),(1.50,.253,.145,0),(1.82,.297,.155,0),(2.00,.326,.146,0),(2.09,.24,.113,0),(2.13,.12,.09,0)],"shirt","body")
lathe("Chaleco de trabajo",[(1.17,.254,.15,-.005),(1.26,.272,.163,-.005),(1.57,.265,.16,-.006),(1.92,.31,.158,-.005),(2.023,.30,.146,0),(2.052,.22,.115,0)],"vest","body")
ell("Cuello", (0,-.017,2.144),(.108,.101,.123),"skin","head")
for q in (-1,1):
    ell("Cuello de camisa",(.091*q,-.113,2.039),(.099,.025,.054),"shirt","body",rot=(0,q*.43,0))
    box("Bolsillo de chaleco",(.145*q,-.151,1.82),(.155,.035,.156),"vestDark","body",.022,rot=(0,q*.065,0))
    box("Solapa",(.145*q,-.177,1.879),(.164,.026,.049),"vestBorder","body",.013)
    ell("Broche",(.145*q,-.195,1.871),(.012,.005,.012),"zip","body",8,6)
    box("Bolsillo de cintura",(.16*q,-.133,1.30),(.128,.04,.094),"vestDark","body",.021,rot=(0,-q*.15,0))
seam("Cierre", (0,-.17,1.24),(0,-.17,1.98),.012,"dark","body")
box("Tirador del cierre",(0,-.188,1.83),(.031,.012,.05),"zip","body",.006)
ell("Parche de hoja",(-.169,-.180,1.955),(.064,.013,.027),"capBadge","body")
ell("Hoja bordada",(-.169,-.194,1.955),(.032,.008,.012),"leaf","body",rot=(0,-.42,0))
for q,side,upper,elbow,wrist in [
    (1,"R",(.31,0,1.99),(.49,-.045,1.64),(.385,-.29,1.565)),
    (-1,"L",(-.31,0,1.99),(-.475,-.04,1.59),(-.28,-.30,1.49))]:
    arm,fore,hand,leg=["arm"+side,"fore"+side,"hand"+side,"leg"+side]
    capsule("Manga",upper,elbow,.105,"shirt",arm)
    ell("Codo de tela",elbow,(.094,.089,.10),"shirt",fore)
    a,b=Vector(elbow),Vector(wrist);mid=a.lerp(b,.54); cuff=a.lerp(b,.61)
    capsule("Manga arremangada",elbow,mid,.094,"shirt",fore)
    capsule("Dobladillo",mid,cuff,.09,"seam",fore)
    capsule("Antebrazo",a.lerp(b,.42),b,.062,"skin",fore)
    ell("Mano",Vector(wrist)+Vector((-.05*q,-.02,-.015)),(.078,.051,.048),"skin",hand,14)
    ell("Pulgar",Vector(wrist)+Vector((-.045*q,-.061,.015)),(.048,.026,.022),"cheek",hand,10,6,rot=(0,.38*q,0))
    for i in range(3):
        ell("Dedo",Vector(wrist)+Vector((-.098*q,-.022+i*.021,-.024)),(.037,.013,.021),"skin",hand,8,5)
    lathe("Pantalón",[(.18,.093,.09,-.01),(.30,.106,.102,-.004),(.50,.112,.104,.006),(.68,.111,.112,0),(.92,.135,.130,.005),(1.13,.149,.143,0),(1.24,.126,.127,0)],"pants",leg)
    # Offset the procedural trouser mesh, whose profiles are centered.
    o=parts[-1][0];o.location.x+=.151*q
    box("Bolsillo cargo",(.212*q,-.099,.84),(.145,.049,.17),"pocket",leg,.022,rot=(0,.13*q,0))
    box("Costura cargo",(.213*q,-.128,.916),(.141,.022,.033),"seam",leg,.008,rot=(0,.13*q,0))
    box("Suela",(.149*q,-.08,.062),(.218,.335,.096),"sole",leg,.037,rot=(0,0,q*.06))
    ell("Borcego",(.149*q,-.093,.123),(.109,.173,.089),"boots",leg,16)
    ell("Caña de borcego",(.149*q,-.006,.183),(.095,.103,.116),"boots",leg)
    for i in range(2):
        box("Cordones",(.149*q,-.149+i*.032,.195+i*.015),(.092,.013,.014),"lace",leg,.005)
# Open notebook with printed lines and a spine. Tilt it so the pages read in a frontal pose.
tilt=(.27,0,0)
for q in (-1,1):
    rot=(.26, q*.15, 0)
    box("Tapa de libreta",(-.116+.107*q,-.358,1.521),(.215,.038,.19),"book","book",.014,rot)
    box("Canto de papel",(-.116+.101*q,-.378,1.535),(.193,.037,.17),"paperSide","book",.012,rot)
    box("Página",(-.116+.101*q,-.401,1.537),(.181,.012,.16),"paper","book",.007,rot)
    for j in range(3):
        box("Línea de notas",(-.116+.101*q,-.412-.006*j,1.569-.025*j),(.113,.005,.005),"ink","book",0,rot)
seam("Lomo de libreta",(-.114,-.377,1.445),(-.114,-.418,1.61),.011,"book","book")
capsule("Lápiz",(.342,-.352,1.54),(.037,-.436,1.635),.011,"pencil","handR")
# Sculpt the head through elliptic profiles: narrower jaw, round temples, cheek planes.
lathe("Cabeza",[(2.225,.068,.081,-.014),(2.25,.118,.116,-.025),(2.296,.154,.145,-.014),(2.369,.188,.169,-.014),(2.469,.199,.177,-.012),(2.56,.197,.169,.0),(2.658,.179,.148,.014),(2.702,.108,.10,.016)],"skin","head",28)
for q in (-1,1):
    ell("Oreja",(.192*q,-.012,2.446),(.048,.053,.078),"skin","head",14)
    ell("Interior de oreja",(.207*q,-.058,2.447),(.023,.015,.044),"ear","head")
    ell("Mejilla",(.112*q,-.132,2.404),(.072,.047,.053),"cheek","head",16,10)
    ell("Patilla",(.165*q,-.044,2.413),(.028,.069,.074),"beard","head")
    ell("Cuenca",(.083*q,-.176,2.503),(.068,.028,.038),"crease","head",16)
    ell("Ojo",(.083*q,-.184,2.507),(.050,.023,.026),"white","blink",16)
    ell("Iris",(.076*q,-.204,2.506),(.018,.010,.021),"iris","blink",12)
    ell("Pupila",(.076*q,-.213,2.506),(.009,.004,.013),"pupil","blink")
    ell("Reflejo",(.076*q-.005,-.218,2.514),(.005,.003,.005),"glint","blink",8,5)
    ell("Ceja",(.085*q,-.178,2.560),(.060,.026,.017),"brow","head",14,8,rot=(0,q*.13,0))
    ell("Ala nasal",(.030*q,-.201,2.419),(.027,.038,.024),"nose","head")
    ell("Bigote",(.036*q,-.198,2.377),(.052,.030,.018),"beard","head",14,8,rot=(0,q*.14,0))
    ell("Barba lateral",(.102*q,-.119,2.321),(.061,.054,.062),"beard","head",14)
    ell("Canas",(.091*q,-.167,2.305),(.033,.014,.045),"beardL","head",12)
ell("Tabique", (0,-.178,2.459),(.036,.05,.069),"skin","head",16,10,rot=(-.24,0,0))
ell("Punta de nariz",(0,-.224,2.433),(.045,.044,.032),"nose","head",16,10)
ell("Mandíbula", (0,-.113,2.281),(.112,.064,.053),"beard","jaw",18)
ell("Barba de mentón",(0,-.163,2.283),(.079,.024,.033),"beardL","jaw",16)
ell("Labio inferior",(0,-.193,2.318),(.057,.017,.011),"lips","jaw",14)
ell("Boca", (0,-.208,2.342),(.069,.019,.021),"mouth","mouth",20,10)
ell("Dientes superiores", (0,-.222,2.353),(.048,.007,.007),"teeth","mouth",16,6)
ell("Lengua", (0,-.224,2.331),(.026,.008,.006),"tongue","mouth",12,6)
# Signature field cap, shaped visor and stitched leaf patch.
ell("Pelo", (0,.039,2.594),(.201,.159,.124),"hair","head",20)
lathe("Copa de gorra",[(2.602,.204,.174,.008),(2.628,.211,.178,.013),(2.705,.204,.175,.025),(2.776,.171,.149,.035),(2.806,.09,.086,.035)],"cap","head",24)
ell("Visera", (0,-.187,2.606),(.214,.157,.031),"capBand","head",24,10,rot=(.12,0,0))
ell("Parche de la gorra",(0,-.143,2.708),(.066,.018,.037),"capBadge","head",16)
ell("Emblema vegetal",(0,-.161,2.709),(.033,.008,.015),"leaf","head",12,8,rot=(0,.45,0))
seam("Nervadura del emblema",(-.022,-.169,2.696),(.019,-.169,2.720),.004,"capBadge","head")
ell("Botón de gorra",(0,.035,2.808),(.024,.023,.012),"capBand","head")

bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
out_parts={}; palette=list(hexes.values()); colors=list(hexes)
for o,node,mat in parts:
    # Evaluate Blender's bevels and orientation. Coordinates remain local to each joint.
    obj=o.evaluated_get(dg);mesh=obj.to_mesh();mesh.calc_loop_triangles()
    world=obj.matrix_world
    normalmat=world.to_3x3().inverted().transposed()
    center=Vector(nodes[node]["world"])
    data=out_parts.setdefault(node,[[],[]]); verts,faces=data
    lookup={}
    for tri in mesh.loop_triangles:
        ids=[]
        for loop in tri.loops:
            pos=world@mesh.vertices[mesh.loops[loop].vertex_index].co-center
            try:n=(normalmat@mesh.corner_normals[loop].vector).normalized()
            except AttributeError:n=(normalmat@(mesh.vertices[mesh.loops[loop].vertex_index].normal if mesh.polygons[tri.polygon_index].use_smooth else tri.normal)).normalized()
            key=(*[round(float(k)*4096) for k in (pos.x,pos.z,-pos.y)],*[round(float(k)*127) for k in (n.x,n.z,-n.y)],colors.index(mat))
            if key not in lookup:
                lookup[key]=len(verts)//7;verts.extend(key)
            ids.append(lookup[key])
        faces.extend(ids)
    obj.to_mesh_clear()
data={"palette":palette,"parts":[]}
order=list(nodes)
for name,pivot in nodes.items():
    v=pivot.location
    data["parts"].append([name,order.index(pivot.parent.name) if pivot.parent else -1,[v.x,v.z,-v.y],*out_parts.get(name,[[],[]])])
(out/"site/tagolab-tago-figura.bin").write_bytes(gzip.compress(json.dumps(data,separators=(",",":")).encode(),compresslevel=9,mtime=0))

# A reusable Blender scene: the same articulation remains editable, with sample welcome keyframes.
def point(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()
def area(n,power,loc,color,size):
    d=bpy.data.lights.new(n,"AREA");d.energy=power;d.color=color;d.shape="DISK";d.size=size
    o=bpy.data.objects.new(n,d);bpy.context.collection.objects.link(o);o.location=loc;point(o,(0,0,1.5))
area("Luz principal",260,(-3,-4,5),(1,.86,.70),3)
area("Relleno",120,(3,-3,3),(.73,.85,1),3)
area("Contraluz",240,(.5,2,4),(1,.9,.73),2)
d=bpy.data.cameras.new("Cámara Tago");cam=bpy.data.objects.new("Cámara Tago",d);bpy.context.collection.objects.link(cam)
cam.location=(.67,-8,1.81);point(cam,(0,0,1.43));d.type="ORTHO";d.ortho_scale=3.12
sc=bpy.context.scene;sc.camera=cam;sc.render.engine="BLENDER_WORKBENCH"
sc.display.shading.light="STUDIO";sc.display.shading.studiolight_rotate_z=.16;sc.display.shading.color_type="MATERIAL"
sc.display.shading.show_shadows=True;sc.display.shading.show_cavity=True;sc.display.shading.cavity_type="BOTH"
sc.render.film_transparent=True;sc.render.resolution_x=290;sc.render.resolution_y=540;sc.render.resolution_percentage=100
sc.render.image_settings.file_format="PNG";sc.render.image_settings.color_mode="RGBA";sc.render.filepath=str(out/"tago-blender.png")
sc.render.fps=30;sc.frame_end=120
for frame,k in [(1,0),(30,1),(40,.8),(48,1),(60,0),(120,0)]:
    for name,rot in {"head":(0,-.08*k,.11*k),"armR":(-.70*k,-1.13*k,0),"foreR":(0,-.52*k,0),"handR":(0,(.3 if frame==40 else -.2)*k,0)}.items():
        ob=nodes[name];ob.rotation_euler=rot;ob.keyframe_insert(data_path="rotation_euler",frame=frame)
sc.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"TagoLab-Tago.blend"),compress=True)
try:bpy.ops.render.render(write_still=True)
except RuntimeError as e:print("Preview unavailable:",e)
