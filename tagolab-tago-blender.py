"""Build Tago in Blender: blender -b -t 4 --python tagolab-tago-blender.py.
For the facial projection, save the Terapéutica Vegetal cover as portada.png:
https://lemarscience.github.io/proteccion-vegetal/imagenes/terapeutica.png
Run from a directory containing site/; the Blender scene is saved beside it."""
import bpy, math, gzip, json
from mathutils import Vector
from math import pi
from pathlib import Path
out=Path.cwd()
# Reference: Terapéutica Vegetal cover, Protección Vegetal.
# Keep a local portada.png in the build directory to project the original skin/facial-hair colors.
refPath=out/"portada.png"
reference=None
bpy.ops.wm.read_factory_settings(use_empty=True)
if refPath.exists():
    ref=bpy.data.images.load(str(refPath))
    ref.colorspace_settings.name="sRGB"
    import array
    refPixels=array.array("f",[0])*(ref.size[0]*ref.size[1]*4)
    ref.pixels.foreach_get(refPixels)
    reference=(ref.size[0],ref.size[1],refPixels)
    ref.pack()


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

hexes={"skin":"bf866b","cheek":"c28670","nose":"bd7a61","crease":"9e5a44","ear":"ab6b52",
"beard":"7d7468","beardL":"b2a69a","brow":"604536","hair":"776e60","white":"dbc6b4","iris":"53634a","pupil":"1f2a24","glint":"ffffff",
"lips":"9b5544","mouth":"442824","teeth":"ebe4d1","tongue":"ba695c","cap":"a08865","capBand":"b59b77","capBadge":"ae9370","leaf":"354634",
"shirt":"d4b78b","seam":"b29871","vest":"47513e","vestDark":"353d30","vestBorder":"5e6852","zip":"c6b990","dark":"3d4532","pants":"595944","pocket":"686750","boots":"68513a","sole":"352d25","lace":"998467",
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
lathe("Chaleco de trabajo",[(1.17,.254,.15,-.005),(1.26,.272,.163,-.005),(1.57,.265,.16,-.006),(1.92,.321,.167,-.006),(2.023,.316,.153,-.002),(2.061,.264,.135,0)],"vest","body")
ell("Cuello", (0,-.017,2.144),(.108,.101,.142),"skin","head")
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
profiles=[(2.211,.051,.059,-.027),(2.238,.097,.09,-.028),(2.27,.131,.116,-.024),
 (2.32,.153,.138,-.023),(2.369,.169,.156,-.021),(2.419,.183,.164,-.018),(2.467,.187,.171,-.015),
 (2.508,.181,.171,-.011),(2.55,.179,.165,-.004),(2.589,.174,.153,.009),(2.641,.160,.139,.015),
 (2.682,.127,.115,.019),(2.701,.090,.085,.020)]
dense=[]
for a,b in zip(profiles,profiles[1:]):
    for i in range(4):
        t=i/4;dense.append(tuple(v+(w-v)*t for v,w in zip(a,b)))
lathe("Cabeza",dense+[profiles[-1]],"skin","head",48)
for q in (-1,1):
    ell("Oreja",(.192*q,-.012,2.446),(.048,.053,.078),"skin","head",14)
    ell("Interior de oreja",(.207*q,-.058,2.447),(.023,.015,.044),"ear","head")
    ell("Patilla",(.174*q,-.028,2.491),(.019,.059,.102),"beard","head")
    ell("Cuenca",(.081*q,-.167,2.500),(.056,.020,.022),"crease","head",20)
    ell("Ojo",(.082*q,-.186,2.503),(.035,.011,.012),"white","blink",20)
    ell("Iris",(.076*q,-.196,2.503),(.016,.008,.014),"iris","blink",12)
    ell("Pupila",(.076*q,-.202,2.503),(.009,.004,.010),"pupil","blink")
    ell("Reflejo",(.076*q-.004,-.207,2.510),(.0025,.002,.0025),"glint","blink",8,5)
    seam("Ceja interior",(.028*q,-.187,2.536),(.079*q,-.18,2.546),.0085,"brow","head")
    seam("Ceja exterior",(.077*q,-.182,2.546),(.13*q,-.155,2.541),.0075,"brow","head")
    ell("Ala nasal",(.030*q,-.201,2.419),(.027,.038,.024),"nose","head")
    ell("Bigote",(.042*q,-.193,2.367),(.052,.018,.013),"beard","head",16,10,rot=(0,q*.22,0))
ell("Tabique", (0,-.178,2.459),(.036,.05,.069),"skin","head",16,10,rot=(-.24,0,0))
ell("Punta de nariz",(0,-.224,2.433),(.039,.034,.028),"nose","head",22,14)
ell("Mandíbula", (0,-.113,2.281),(.107,.061,.062),"beard","jaw",28)
ell("Barba de mentón",(0,-.158,2.269),(.083,.03,.039),"beardL","jaw",24,12)
ell("Labio inferior",(0,-.197,2.333),(.057,.014,.006),"lips","jaw",14)
ell("Boca", (0,-.208,2.342),(.076,.017,.020),"mouth","mouth",26,12)
ell("Dientes superiores", (0,-.222,2.353),(.037,.006,.003),"teeth","mouth",16,6)
ell("Lengua", (0,-.224,2.331),(.026,.008,.006),"tongue","mouth",12,6)
# Signature field cap, shaped visor and stitched leaf patch.
ell("Pelo", (0,.039,2.594),(.201,.159,.124),"hair","head",20)
lathe("Copa de gorra",[(2.602,.204,.174,.008),(2.628,.211,.178,.013),(2.705,.204,.175,.025),(2.776,.171,.149,.035),(2.806,.09,.086,.035)],"cap","head",24)
ell("Visera", (0,-.187,2.606),(.214,.157,.031),"capBand","head",24,10,rot=(.12,0,0))
for q in (-1,1):
    seam("Costura curva de la gorra",(.091*q,-.143,2.64),(.064*q,-.112,2.747),.006,"capBand","head")
    seam("Costura superior de la gorra",(.064*q,-.112,2.747),(.035*q,-.052,2.793),.005,"capBand","head")
ell("Botón de gorra",(0,.035,2.808),(.024,.023,.012),"capBand","head")

# Physical height -> [left, center, right] photo landmarks in the 2× reference crop.
face_rows=[
 (2.216,(187,594,290,628,347,593)), (2.27,(145,528,277,590,403,521)),
 (2.318,(131,475,273,546,431,468)), (2.345,(122,451,268,500,442,430)),
 (2.371,(114,425,259,457,448,399)), (2.413,(106,394,249,420,452,363)),
 (2.454,(100,372,247,373,453,330)), (2.502,(101,354,241,337,449,305)),
 (2.545,(102,320,241,301,441,273)), (2.586,(112,279,246,261,439,249)),
 (2.635,(129,230,261,212,446,218)), (2.696,(150,186,269,182,442,195))
]
def sample_face(pos,n,default):
    if not reference or pos.y>-.032 or pos.z<2.216 or pos.z>2.696:return default
    j=next((i for i in range(len(face_rows)-1) if pos.z<=face_rows[i+1][0]),len(face_rows)-2)
    lo,a=face_rows[j];hi,b=face_rows[j+1];t=(pos.z-lo)/(hi-lo)
    row=[u+(v-u)*t for u,v in zip(a,b)]
    x=pos.x
    # The sculpt stays symmetrical; the reference corrects the original head tilt.
    weight=min(1,abs(x)/max(.06,.181-(.07*max(0,(2.34-pos.z)/.13))))
    cx,cy=row[2],row[3]
    k=0 if x<0 else 4
    rx=cx+(row[k]-cx)*weight;ry=cy+(row[k+1]-cy)*weight
    # Remove the photographed open mouth and eye whites beneath the animated features.
    if 2.319<pos.z<2.36 and abs(x)<.076:ry+=36*(1-abs(x)/.076)
    if 2.484<pos.z<2.519 and .045<abs(x)<.113:ry+=23
    rw,rh,pix=reference
    px=max(0,min(rw-1,round(1500+rx*.5)));py=max(0,min(rh-1,round(5+ry*.5)))
    i=((rh-1-py)*rw+px)*4
    photo=list(pix[i:i+3])
    # Image pixels here are encoded sRGB; Blender material colors are linearized below.
    # Curved sides blend smoothly back to pigment instead of showing the photograph's background.
    blend=max(0,min(1,(-n.y+.13)/.63))*max(0,min(1,(-pos.y-.032)/.063))*.86
    return [max(0,min(1,u*(1-blend)+v*blend)) for u,v in zip(default,photo)]

def color_hex(rgb):return "".join(f"{max(0,min(255,round(c*63)*4)):02x}" for c in rgb)
skin_parts={"Cabeza","Mandíbula","Barba de mentón"}
palette=list(hexes.values());color_lookup={h:i for i,h in enumerate(palette)}
def sample_index(pos,n,mat,project):
    if not project:return color_lookup[hexes[mat]]
    h=hexes[mat];base=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    chosen=color_hex(sample_face(pos,n,base))
    if chosen not in color_lookup:
        color_lookup[chosen]=len(palette);palette.append(chosen)
    return color_lookup[chosen]

# Bake point colors to the Blender sculpt too; web rendering reads the same projection.
bpy.context.view_layer.update()
for o,part,mat in parts:
    if o.name not in skin_parts:continue
    att=o.data.color_attributes.new(name="Rostro de Terapéutica Vegetal",type="FLOAT_COLOR",domain="POINT")
    o.data.color_attributes.active_color=att
    world=o.matrix_world;normalmat=world.to_3x3().inverted().transposed()
    default=[int(hexes[mat][k:k+2],16)/255 for k in (0,2,4)]
    for v,color in zip(o.data.vertices,att.data):
        color.color=(*[lin(c) for c in sample_face(world@v.co,(normalmat@v.normal).normalized(),default)],1)
    shaded=mats[mat].copy()
    shaded.use_nodes=True;tree=shaded.node_tree
    attr=tree.nodes.new("ShaderNodeVertexColor");attr.layer_name=att.name
    tree.links.new(attr.outputs["Color"],tree.nodes.get("Principled BSDF").inputs["Base Color"])
    tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value=.68
    o.data.materials[0]=shaded

bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
out_parts={}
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
            absolute=world@mesh.vertices[mesh.loops[loop].vertex_index].co
            pos=absolute-center
            try:n=(normalmat@mesh.corner_normals[loop].vector).normalized()
            except AttributeError:n=(normalmat@(mesh.vertices[mesh.loops[loop].vertex_index].normal if mesh.polygons[tri.polygon_index].use_smooth else tri.normal)).normalized()
            key=(*[round(float(k)*4096) for k in (pos.x,pos.z,-pos.y)],*[round(float(k)*127) for k in (n.x,n.z,-n.y)],sample_index(absolute,n,mat,o.name in skin_parts))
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
sc_world=bpy.data.worlds.new("Luz de ambiente");sc_world.use_nodes=True;sc_world.node_tree.nodes["Background"].inputs[0].default_value=(.77,.85,1,1);sc_world.node_tree.nodes["Background"].inputs[1].default_value=.34
sc=bpy.context.scene;sc.world=sc_world;sc.camera=cam;sc.render.engine="CYCLES";sc.cycles.samples=44;sc.cycles.use_denoising=False
sc.display.shading.light="STUDIO";sc.display.shading.studiolight_rotate_z=.16;sc.display.shading.color_type="MATERIAL"
sc.display.shading.show_shadows=True;sc.display.shading.show_cavity=True;sc.display.shading.cavity_type="BOTH"
sc.render.film_transparent=True;sc.render.resolution_x=315;sc.render.resolution_y=560;sc.render.resolution_percentage=100
sc.render.image_settings.file_format="PNG";sc.render.image_settings.color_mode="RGBA";sc.render.filepath=str(out/"tago-blender.png")
sc.render.fps=30;sc.frame_end=120
for frame,k in [(1,0),(30,1),(40,.8),(48,1),(60,0),(120,0)]:
    for name,rot in {"head":(0,-.08*k,.11*k),"armR":(-.70*k,-1.13*k,0),"foreR":(0,-.52*k,0),"handR":(0,(.3 if frame==40 else -.2)*k,0)}.items():
        ob=nodes[name];ob.rotation_euler=rot;ob.keyframe_insert(data_path="rotation_euler",frame=frame)
sc.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"TagoLab-Tago.blend"),compress=True)
try:bpy.ops.render.render(write_still=True)
except RuntimeError as e:print("Preview unavailable:",e)
