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
    ref.pack();ref.use_fake_user=True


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
joint("portrait",(0,-.005,2.14),"head")
joint("armR",(.31,0,1.99),"body")
joint("foreR",(.49,-.045,1.64),"armR")
joint("handR",(.385,-.29,1.565),"foreR")
joint("armL",(-.31,0,1.99),"body")
joint("foreL",(-.475,-.04,1.59),"armL")
joint("handL",(-.28,-.30,1.49),"foreL")
joint("book",(-.12,-.316,1.53),"body")
joint("page",(-.112,-.408,1.535),"book")
joint("legR",(.16,0,1.15))
joint("legL",(-.16,0,1.15))

hexes={"skin":"bf866b","cheek":"c28670","nose":"bd7a61","crease":"9e5a44","ear":"ab6b52",
"beard":"7d7468","beardL":"b2a69a","brow":"604536","hair":"776e60","white":"dbc6b4","iris":"53634a","pupil":"1f2a24","glint":"ffffff",
"lips":"9b5544","mouth":"442824","teeth":"ebe4d1","tongue":"ba695c","cap":"a08865","capBand":"b59b77","capBadge":"ae9370","leaf":"354634",
"shirt":"d4b78b","seam":"b29871","vest":"47513e","vestDark":"353d30","vestBorder":"5e6852","zip":"c6b990","dark":"3d4532","pants":"595944","pocket":"686750","boots":"68513a","sole":"352d25","lace":"998467",
"book":"5a3d2b","paper":"fff2cf","paperSide":"cdb88f","ink":"577165","pencil":"dbaa48","binding":"a48052","corrected":"7b4137","graph":"b9c3ac","cord":"8d392c"}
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
# A field notebook with cross-sectioned page edges, hand ruling, and a movable upper leaf.
for q in (-1,1):
    rot=(.28,q*.14,0)
    center=-.112+.117*q
    box("Tapa de cuero satinado",(center,-.366,1.517),(.237,.045,.226),"book","book",.018,rot)
    box("Bloque de hojas",(center,-.394,1.530),(.219,.036,.209),"paperSide","book",.012,rot)
    for k in range(4):
        box("Borde de hoja",(center,-.405+k*.004,1.432+k*.002),(.200,.007,.005),"paper" if k%2 else "binding","book",.001,rot)
    pageNode="page" if q==1 else "book"
    box("Hoja superior de la libreta",(center,-.418,1.534),(.211,.008,.203),"paper",pageNode,.004,rot)
    for k in range(5):
        z=1.593-k*.030
        box("Renglón de campo",(center,-.435+.008*(2-k),z),(.175,.003,.0035),"graph",pageNode,0,rot)
        if q<0 and k<4:
            offset=.015+(k%2)*.017
            box("Anotación con lápiz",(center-offset,-.436+.008*(2-k),z+.004),(.104+offset/2,.004,.005),"ink",pageNode,0,rot)
    if q<0:
        box("Título de la página",(center,-.415,1.624),(.118,.004,.009),"corrected","book",0,rot)
    else:
        for k,h in enumerate((.028,.049,.061,.042)):
            box("Mini gráfico de campo",(center-.059+k*.031,-.443,1.497+h/2),(.015,.004,h),"ink","page",.001,rot)
seam("Lomo cosido",(-.112,-.397,1.423),(-.112,-.439,1.631),.015,"binding","book")
for k in range(3):
    z=1.465+.060*k
    ell("Punto de costura en lomo",(-.112,-.433+.006*k,z),(.019,.008,.006),"book","book",9,6)
seam("Marcador de tela",(-.112,-.426,1.439),(-.086,-.431,1.393),.008,"cord","book")
tip=(.037,-.451,1.640)
capsule("Cuerpo de lápiz (.12)",(.345,-.352,1.54),(.071,-.441,1.628),.011,"pencil","handR")
capsule("Madera del lápiz",(.083,-.438,1.625),tip,.007,"binding","handR")
capsule("Mina de grafito",(.049,-.448,1.638),(.028,-.454,1.644),.004,"dark","handR")
capsule("Férula de lápiz",(.327,-.358,1.547),(.350,-.350,1.539),.012,"zip","handR")
ell("Goma de borrar",(.354,-.348,1.537),(.015,.011,.010),"corrected","handR",10,6)

ell("Cuello", (0,-.006,2.153),(.112,.113,.141),"skin","head",20,12)
# Frontal UV island: the scanlines follow the real outline (hat, ears, cheeks, chin).
# The original photo is loaded into Blender and sewn to a curved surface, rather than
# projecting colors onto unrelated prefab eyes/nose geometry.
contour=[
 (76,346,387),(82,313,420),(96,274,454),(114,234,483),(137,208,510),
 (159,197,527),(180,182,539),(199,167,548),(218,146,552),(235,128,554),
 (253,117,554),(272,111,552),(286,113,551),(301,126,556),(316,126,566),
 (333,126,571),(351,128,570),(374,132,563),(397,136,555),(422,142,550),
 (444,150,535),(462,157,517),(478,165,511),(497,168,508),(523,173,507),
 (549,184,499),(574,200,487),(594,217,470),(612,234,454),(634,250,432),
 (651,264,413),(665,284,391),(678,308,373),(686,326,352)]
pxstep=.000970
def warp(ux,uy):
    theta=math.radians(9);dx,dy=ux-328,uy-394
    return (1500+(275+math.cos(theta)*dx+math.sin(theta)*dy)*.5,
      5+(355-math.sin(theta)*dx+math.cos(theta)*dy)*.5)
def fetchpixel(x,y):
    if not reference:return (.74,.57,.42)
    w,h,a=reference
    x=max(0,min(w-2,x));y=max(0,min(h-2,y))
    ix,iy=int(x),int(y);fx=x-ix;fy=y-iy
    i=((h-1-iy)*w+ix)*4
    return tuple((a[i+k]*(1-fx)+a[i+4+k]*fx)*(1-fy)+(a[i-w*4+k]*(1-fx)+a[i-w*4+4+k]*fx)*fy for k in range(3))
def cross_section(v):
    a,b=next(((a,b) for a,b in zip(contour,contour[1:]) if a[0]<=v<=b[0]),(contour[-2],contour[-1]))
    k=(v-a[0])/(b[0]-a[0]);return tuple(x+(y-x)*k for x,y in zip(a[1:],b[1:]))
def gauss(x,y,cx,cy,rx,ry):return math.exp(-((x-cx)/rx)**2-((y-cy)/ry)**2)
front_rows=67;along=44;tail=18;cols=along+tail
verts=[];faces=[];uvs=[];portrait_colors=[]
for j in range(front_rows):
    v=76+(686-76)*j/(front_rows-1)
    left,right=cross_section(v)
    # A 1.8px inset keeps the scanline mesh inside the photographic edge as it rotates.
    left+=1.8;right-=1.8
    for i in range(cols):
        front=i<=along
        th=-pi/2+pi*i/along if front else pi/2+pi*(i-along)/tail
        u=math.sin(th)
        ux=left+(u+1)*(right-left)*.5
        px,py=warp(ux,v)
        x=(ux-335)*pxstep
        z=2.817-(v-76)*.000946
        arc=math.cos(th)
        # Cheeks, bridge, nose tip and visor give the photograph genuine depth and parallax.
        if front:
            base=.138+(.022 if v<325 else 0)
            y=-.016-base*arc
            y-=.049*gauss(ux,v,309,449,48,49)+.028*gauss(ux,v,310,405,33,69)
            y-=.023*gauss(ux,v,215,419,57,41)+.019*gauss(ux,v,396,421,54,46)
            y-=.045*gauss(ux,v,329,247,185,34)
            y-=.017*gauss(ux,v,314,552,69,48)
            c=fetchpixel(px,py)
        else:
            # Side/back stays three-dimensional, with hair/canvas color matching the rim.
            y=-.016-(.141 if v<549 else .093)*arc
            sidepx,sidepy=warp((right-9 if u>0 else left+9),v)
            side=fetchpixel(sidepx,sidepy)
            neutral=(.56,.46,.32) if v<299 else (.43,.35,.28) if v<550 else (.53,.43,.37)
            k=min(.61,abs(arc)*.64)
            c=tuple(a*(1-k)+b*k for a,b in zip(side,neutral))
        verts.append((x,y,z));uvs.append((px/reference[0],1-py/reference[1]) if reference else (0,0))
        portrait_colors.append(c)

for r in range(front_rows-1):
    for k in range(cols):
        z=r*cols;k2=(k+1)%cols
        faces.append((z+k,z+cols+k,z+cols+k2,z+k2))
faces.extend([tuple(reversed(range(cols))),tuple((front_rows-1)*cols+i for i in range(cols))])
mesh=bpy.data.meshes.new("Malla fotográfica 3D");mesh.from_pydata(verts,[],faces);mesh.update()
o=bpy.data.objects.new("Cara alineada a la portada",mesh);bpy.context.collection.objects.link(o)
face=finish(o,"Cara alineada a la portada","skin","portrait")
uv=mesh.uv_layers.new(name="Portada · UV calibrada")
for loop in mesh.loops:uv.data[loop.index].uv=uvs[loop.vertex_index]
color=mesh.color_attributes.new(name="Pigmento horneado de la portada",type="FLOAT_COLOR",domain="POINT")
for v,c in zip(color.data,portrait_colors):v.color=(*map(lin,c),1)
mesh.color_attributes.active_color=color
texMat=bpy.data.materials.new("Portada original · textura de la cara");texMat.use_nodes=True
backMat=bpy.data.materials.new("Pigmento · nuca y laterales");backMat.use_nodes=True
nodes_m=texMat.node_tree
if reference:
    image=nodes_m.nodes.new("ShaderNodeTexImage");image.image=ref;image.interpolation="Linear"
    u=nodes_m.nodes.new("ShaderNodeUVMap");u.uv_map=uv.name
    nodes_m.links.new(u.outputs["UV"],image.inputs["Vector"])
    nodes_m.links.new(image.outputs["Color"],nodes_m.nodes.get("Principled BSDF").inputs["Base Color"])
attr=backMat.node_tree.nodes.new("ShaderNodeVertexColor");attr.layer_name=color.name
backMat.node_tree.links.new(attr.outputs["Color"],backMat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
for m in (texMat,backMat):m.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value=.78
mesh.materials.clear();mesh.materials.append(texMat if reference else backMat);mesh.materials.append(backMat)
for p in mesh.polygons:
    p.material_index=0 if p.index<(front_rows-1)*cols and p.index%cols<along else 1
# Visemes on the real scan; the browser drives the same soft area at runtime.
face.shape_key_add(name="Reposo")
for name, opening, width in [("Habla abierta",.030,1.0),("Vocal redonda",.020,.79),("Vocal extendida",.018,1.12)]:
    key=face.shape_key_add(name=name)
    for i,v in enumerate(mesh.vertices):
        ux=(v.co.x/pxstep)+335;vy=76+(2.817-v.co.z)/.000946
        if i%cols>along:continue
        w=gauss(ux,vy,313,552,90,47)
        key.data[i].co.z-=opening*w
        key.data[i].co.x+=(v.co.x+.021)*(width-1)*w

palette=list(hexes.values());color_lookup={h:i for i,h in enumerate(palette)}
def sample_index(mat,face_id=None):
    if face_id is None:return color_lookup[hexes[mat]]
    c=portrait_colors[face_id]
    h="".join(f"{min(255,round(k*85)*3):02x}" for k in c)
    if h not in color_lookup:
        color_lookup[h]=len(palette);palette.append(h)
    return color_lookup[h]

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
            key=(*[round(float(k)*4096) for k in (pos.x,pos.z,-pos.y)],*[round(float(k)*127) for k in (n.x,n.z,-n.y)],sample_index(mat,mesh.loops[loop].vertex_index if node=="portrait" else None))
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
for frame,angle in [(1,0),(74,0),(89,-1.12),(104,-2.67),(119,0)]:
    nodes["page"].rotation_euler.z=angle
    nodes["page"].keyframe_insert(data_path="rotation_euler",frame=frame)
sc.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"TagoLab-Tago.blend"),compress=True)
try:bpy.ops.render.render(write_still=True)
except RuntimeError as e:print("Preview unavailable:",e)
